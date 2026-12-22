import { createServer, type ServerResponse } from "node:http";
import { existsSync, readFileSync, statSync, watch } from "node:fs";
import { basename, dirname, extname, join, normalize, resolve, sep } from "node:path";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";
import { isSavedMap, paths, projectRoot, readMap } from "./project.js";
import { readChanges } from "./changes.js";
import { getStatus, readSaved } from "./status.js";

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon",
  ".woff2": "font/woff2", ".map": "application/json",
};

/** The built viewer sits beside the bundle in the plugin, in the npm package, or in the monorepo when developing. */
export function findViewerDir(): string | null {
  const here = fileURLToPath(new URL(".", import.meta.url));
  for (const rel of ["viewer", "../viewer-dist", "../../viewer/dist"]) {
    const dir = resolve(here, rel);
    if (existsSync(join(dir, "index.html"))) return dir;
  }
  return null;
}

export function openBrowser(url: string) {
  const [cmd, args] =
    process.platform === "darwin" ? ["open", [url]] :
    process.platform === "win32" ? ["cmd", ["/c", "start", "", url]] :
    ["xdg-open", [url]];
  try {
    const child = spawn(cmd, args, { stdio: "ignore", detached: true });
    child.on("error", () => { /* no browser available: the URL is printed anyway */ });
    child.unref();
  } catch { /* ignore */ }
}

export interface ServeOptions { file: string; port: number; viewerDir: string; version?: string; onStop?: () => void }

/** If a port is busy, this many after it are tried, so that a map that is already open can be found again. */
const PORTS = 10;

/** Tells the maps on one computer apart without giving away where they are. */
const nameOf = (file: string) => createHash("sha256").update(resolve(file)).digest("hex").slice(0, 16);

export interface RunningMap { url: string; version: string; stop: () => Promise<void> }

/** The server that already shows this map, if there is one. */
export async function findRunning(file: string, firstPort: number): Promise<RunningMap | null> {
  const ask = async (port: number): Promise<RunningMap | null> => {
    const url = `http://localhost:${port}`;
    try {
      const about = await (await fetch(`${url}/__about`, { signal: AbortSignal.timeout(500) })).json() as { flowlens?: string; map?: string };
      if (about?.map !== nameOf(file) || typeof about.flowlens !== "string") return null;
      return { url, version: about.flowlens, stop: async () => { await fetch(`${url}/__stop`, { method: "POST", headers: { "x-flowlens": "stop" } }); } };
    } catch { return null; }
  };
  const found = await Promise.all(Array.from({ length: PORTS }, (_, i) => firstPort + i).filter((p) => p > 0 && p < 65536).map(ask));
  return found.find((f) => f !== null) ?? null;
}

export async function startServer({ file, port, viewerDir, version = "", onStop }: ServeOptions): Promise<{ url: string; close: () => void; viewers: () => number }> {
  const clients = new Set<ServerResponse>();
  let timer: NodeJS.Timeout | undefined;
  // Tell open pages to reload when the agent rewrites flow.json.
  // Watch the folder, not the file: editors and agents often replace a file, which would end a file-level watch.
  const watchFor = (path: string) => watch(dirname(path), (_event, changed) => {
    if (changed && changed !== basename(path)) return;
    clearTimeout(timer);
    timer = setTimeout(() => clients.forEach((c) => c.write("data: changed\n\n")), 150);
  });
  const root = isSavedMap(file) ? projectRoot(file) : null, watchers = [watchFor(file)];
  if (root && existsSync(dirname(paths(root).findings))) watchers.push(watchFor(paths(root).findings));

  let boundPort = 0;
  const handle = (req: import("node:http").IncomingMessage, res: ServerResponse) => {
    // The map describes the project's weak spots, so refuse requests whose Host is not this machine.
    // This blocks DNS-rebinding, where a web page tricks the browser into reading a local server.
    const host = (req.headers.host ?? "").toLowerCase();
    if (host !== `localhost:${boundPort}` && host !== `127.0.0.1:${boundPort}`) { res.writeHead(403).end("forbidden host"); return; }
    res.setHeader("x-content-type-options", "nosniff");
    res.setHeader("referrer-policy", "no-referrer");
    const url = new URL(req.url ?? "/", "http://localhost");
    if (url.pathname === "/flow.json") {
      try {
        const map = JSON.stringify(readMap(file));
        res.writeHead(200, { "content-type": TYPES[".json"], "cache-control": "no-store" });
        res.end(map);
      } catch { res.writeHead(404).end("map not found or not finished"); }
      return;
    }
    if (url.pathname === "/__about") {
      res.writeHead(200, { "content-type": TYPES[".json"], "cache-control": "no-store" });
      res.end(JSON.stringify({ flowlens: version, map: nameOf(file) }));
      return;
    }
    // Another website cannot send this header without asking first, and the answer to that is no.
    if (url.pathname === "/__stop") {
      if (!onStop || req.method !== "POST" || req.headers["x-flowlens"] !== "stop") { res.writeHead(403).end("forbidden"); return; }
      res.writeHead(204).end();
      onStop();
      return;
    }
    // Which parts are behind the code, and what the last update changed. Null for a map that is not saved in a project.
    if (url.pathname === "/status.json") {
      const saved = root ? readSaved(root) : null;
      const status = root && saved && "doc" in saved ? getStatus(root, saved.doc) : null;
      res.writeHead(200, { "content-type": TYPES[".json"], "cache-control": "no-store" });
      res.end(JSON.stringify(status && { ...status, last: readChanges(root!) }));
      return;
    }
    if (url.pathname === "/__events") {
      res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store", connection: "keep-alive" });
      res.write("retry: 1000\n\n");
      clients.add(res);
      req.on("close", () => clients.delete(res));
      return;
    }
    // Static files from the viewer build only. Refuse anything that climbs out of it.
    let decoded: string;
    try { decoded = decodeURIComponent(url.pathname); } catch { res.writeHead(400).end("bad request"); return; }
    if (decoded.includes("\0")) { res.writeHead(400).end("bad request"); return; }
    const rel = normalize(decoded).replace(/^([/\\])+/, "");
    let target = resolve(viewerDir, rel || "index.html");
    if (target !== viewerDir && !target.startsWith(viewerDir + sep)) { res.writeHead(403).end("forbidden"); return; }
    if (!existsSync(target) || statSync(target).isDirectory()) target = join(viewerDir, "index.html");
    res.writeHead(200, { "content-type": TYPES[extname(target)] ?? "application/octet-stream" });
    res.end(readFileSync(target));
  };
  // A bad request must never take the server down.
  const server = createServer((req, res) => {
    try { handle(req, res); }
    catch { if (!res.headersSent) res.writeHead(500); res.end("error"); }
  });

  const listen = (p: number) => new Promise<number>((ok, fail) => {
    server.removeAllListeners("error").once("error", fail);
    // Bind to loopback only: this is a local tool and must not be reachable from the network.
    server.listen(p, "127.0.0.1", () => { boundPort = (server.address() as { port: number }).port; ok(boundPort); });
  });
  let actual = 0;
  for (let i = 0; !actual; i++) {
    const next = port + i;
    try { actual = await listen(port && i < PORTS && next < 65536 ? next : 0); }
    catch (e) { if ((e as NodeJS.ErrnoException).code !== "EADDRINUSE") throw e; }
  }
  return { url: `http://localhost:${actual}`, close: () => { watchers.forEach((w) => w.close()); clients.forEach((c) => c.end()); server.close(); }, viewers: () => clients.size };
}

/** With no page open for this long, a server in the background stops by itself. */
const IDLE = 30 * 60_000;

/** Stops when nobody has looked at the map for a while. */
export function stopWhenIdle(viewers: () => number, stop: () => void, idle = IDLE) {
  let last = Date.now();
  const timer = setInterval(() => {
    if (viewers()) last = Date.now();
    else if (Date.now() - last > idle) { clearInterval(timer); stop(); }
  }, Math.min(30_000, idle / 2));
}

/** Starts the server as a program of its own, so the command that asked for it can finish. */
export function startInBackground(file: string, port: number): Promise<string> {
  return new Promise((ok, fail) => {
    const child = spawn(process.execPath, [process.argv[1]!, "open", file, "--wait", "--no-open", "--port", String(port)], { cwd: homedir(), detached: true, windowsHide: true, stdio: ["ignore", "ignore", "ignore", "ipc"] });
    const failed = () => fail(new Error("The map could not be opened in the background. Run flowlens open --wait to see why."));
    child.once("error", failed);
    child.once("exit", failed);
    child.once("message", (m) => { child.disconnect(); child.unref(); ok((m as { url: string }).url); });
  });
}
