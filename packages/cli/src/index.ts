import { resolve } from "node:path";
import { version } from "../package.json";
import { runValidate } from "./validate.js";
import { runAssemble } from "./assemble.js";
import { findViewerDir, openBrowser, startServer } from "./serve.js";

const HELP = `flowlens: see how your code works

Usage
  flowlens validate <flow.json> [--root dir]  Check a map file and list any problems
                                              (--root: where the project's files are; default is the map's folder)
  flowlens assemble <skeleton.json> <partsDir> [-o flow.json]
                                            Fill a skeleton's top-level nodes from <partsDir>/<id>.json
  flowlens open <flow.json> [options]       Show the map in your browser
  flowlens --version                        Print the version

Options for open
  --port <number>   Port to use (default 4173; a free one is chosen if it is busy)
  --no-open         Print the address but do not launch a browser
`;

async function main(argv: string[]): Promise<number> {
  const [cmd, ...rest] = argv;
  if (!cmd || cmd === "help" || cmd === "--help" || cmd === "-h") { console.log(HELP); return cmd ? 0 : 1; }
  if (cmd === "--version" || cmd === "-v") { console.log(version); return 0; }

  const flags = new Set(rest.filter((a) => a.startsWith("--")));
  const portIdx = rest.indexOf("--port");
  const portArg = portIdx >= 0 ? rest[portIdx + 1] : undefined;
  const rootIdx = rest.indexOf("--root");
  const rootArg = rootIdx >= 0 ? rest[rootIdx + 1] : undefined;
  const positional = rest.filter((a, i) => !a.startsWith("--") && !(portIdx >= 0 && i === portIdx + 1) && !(rootIdx >= 0 && i === rootIdx + 1));
  const file = positional[0];

  if (cmd === "validate") {
    if (!file) { console.error("Missing file. Usage: flowlens validate <flow.json>"); return 1; }
    const r = runValidate(resolve(file), rootArg ? resolve(rootArg) : undefined);
    (r.code ? console.error : console.log)(r.output);
    return r.code;
  }

  if (cmd === "assemble") {
    const outIdx = rest.indexOf("-o");
    const outArg = outIdx >= 0 ? rest[outIdx + 1] : undefined;
    const pos = rest.filter((a, i) => !(a === "-o" || (outIdx >= 0 && i === outIdx + 1)));
    const [skeleton, partsDir] = pos;
    if (!skeleton || !partsDir) { console.error("Usage: flowlens assemble <skeleton.json> <partsDir> [-o flow.json]"); return 1; }
    const r = runAssemble(resolve(skeleton), resolve(partsDir), resolve(outArg ?? "flow.json"));
    (r.code ? console.error : console.log)(r.output);
    return r.code;
  }

  if (cmd === "open") {
    if (!file) { console.error("Missing file. Usage: flowlens open <flow.json>"); return 1; }
    const path = resolve(file);
    // Refuse a map the viewer cannot draw. One that only needs better content still opens.
    const check = runValidate(path);
    if (!check.viewable) { console.error(check.output); return 1; }
    if (check.code) console.error(`${check.output}\nOpening it anyway.\n`);
    const port = portArg === undefined ? 4173 : Number(portArg);
    if (!Number.isInteger(port) || port < 0 || port > 65535) { console.error(`Invalid --port: ${portArg}`); return 1; }
    const viewerDir = findViewerDir();
    if (!viewerDir) { console.error("The viewer is not built. In the repo, run: npm run build"); return 1; }
    const { url } = await startServer({ file: path, port, viewerDir });
    console.log(`flowlens is running at ${url}\nPress Ctrl+C to stop. The page reloads when ${file} changes.`);
    if (!flags.has("--no-open")) openBrowser(url);
    return -1; // keep running
  }

  console.error(`Unknown command: ${cmd}\n\n${HELP}`);
  return 1;
}

main(process.argv.slice(2)).then((code) => { if (code >= 0) process.exit(code); }, (e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
