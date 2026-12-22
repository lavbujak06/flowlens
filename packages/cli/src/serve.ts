import { createServer, type ServerResponse } from "node:http";
import { existsSync, readFileSync, statSync, watch } from "node:fs";
import { basename, dirname, extname, join, normalize, resolve, sep } from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { isSavedMap, paths, projectRoot, readMap } from "./project.js";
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

export interface ServeOptions { file: string; port: number; viewerDir: string }

export async function startServer({ file, port, viewerDir }: ServeOptions): Promise<{ url: string; close: () => void }> {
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
    // Which parts are behind the code. Null for a map that is not saved in a project.
    if (url.pathname === "/status.json") {
      const saved = root ? readSaved(root) : null;
      const status = root && saved && "doc" in saved ? getStatus(root, saved.doc) : null;
      res.writeHead(200, { "content-type": TYPES[".json"], "cache-control": "no-store" });
      res.end(JSON.stringify(status));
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
    server.once("error", fail);
    // Bind to loopback only: this is a local tool and must not be reachable from the network.
    server.listen(p, "127.0.0.1", () => { boundPort = (server.address() as { port: number }).port; ok(boundPort); });
  });
  let actual: number;
  try { actual = await listen(port); }
  catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "EADDRINUSE") throw e;
    actual = await listen(0);
  }
  return { url: `http://localhost:${actual}`, close: () => { watchers.forEach((w) => w.close()); clients.forEach((c) => c.end()); server.close(); } };
}
