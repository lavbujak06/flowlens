import { createServer, type ServerResponse } from "node:http";
import { existsSync, readFileSync, statSync, watch } from "node:fs";
import { extname, join, normalize, resolve, sep } from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon",
  ".woff2": "font/woff2", ".map": "application/json",
};

/** The built viewer sits next to the CLI bundle once packaged, or in the monorepo when developing. */
export function findViewerDir(): string | null {
  const here = fileURLToPath(new URL(".", import.meta.url));
  for (const rel of ["../viewer-dist", "../../viewer/dist"]) {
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
  const watcher = watch(file, () => {
    clearTimeout(timer);
    timer = setTimeout(() => clients.forEach((c) => c.write("data: changed\n\n")), 150);
  });

  const server = createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (url.pathname === "/flow.json") {
      try {
        res.writeHead(200, { "content-type": TYPES[".json"], "cache-control": "no-store" });
        res.end(readFileSync(file));
      } catch { res.writeHead(404).end("flow.json not found"); }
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
    const rel = normalize(decodeURIComponent(url.pathname)).replace(/^([/\\])+/, "");
    let target = resolve(viewerDir, rel || "index.html");
    if (target !== viewerDir && !target.startsWith(viewerDir + sep)) { res.writeHead(403).end("forbidden"); return; }
    if (!existsSync(target) || statSync(target).isDirectory()) target = join(viewerDir, "index.html");
    res.writeHead(200, { "content-type": TYPES[extname(target)] ?? "application/octet-stream" });
    res.end(readFileSync(target));
  });

  const listen = (p: number) => new Promise<number>((ok, fail) => {
    server.once("error", fail);
    // Bind to loopback only: this is a local tool and must not be reachable from the network.
    server.listen(p, "127.0.0.1", () => ok((server.address() as { port: number }).port));
  });
  let actual: number;
  try { actual = await listen(port); }
  catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "EADDRINUSE") throw e;
    actual = await listen(0);
  }
  return { url: `http://localhost:${actual}`, close: () => { watcher.close(); clients.forEach((c) => c.end()); server.close(); } };
}
