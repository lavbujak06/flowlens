import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { version } from "../package.json";
import { runAssemble } from "./assemble.js";
import { runAuto, runHook } from "./hook.js";
import { runPatch, runShow } from "./patch.js";
import { findProject, isSavedMap, paths, projectRoot } from "./project.js";
import { runFindings, runSave } from "./save.js";
import { findRunning, findViewerDir, openBrowser, startInBackground, startServer, stopWhenIdle } from "./serve.js";
import { readSaved, runStatus } from "./status.js";
import { runValidate } from "./validate.js";

const HELP = `flowlens: see how your code works

Usage
  flowlens open [map] [options]             Show the map in your browser
  flowlens stop [map]                       Stop showing the map
  flowlens status [--json]                  List the parts that are behind the code
  flowlens auto [each-reply|on-commit|off]  Choose when Claude updates the map by itself

Used by the skill
  flowlens validate [map] [--root dir]      Check a map file and list any problems
                                            (--root: where the project's files are)
  flowlens save <flow.json> [--root dir]    Save a finished map in flowlens/, and its findings in .flowlens/
                                            (--replace: also when it covers less than the saved one)
  flowlens findings <list.json>             Save the result of a security check
  flowlens show <id> [id...]                Print parts of the saved map, with their arrows and questions
  flowlens patch <patch.json>               Change parts of the saved map and leave the rest alone
  flowlens assemble <skeleton.json> <partsDir> [-o flow.json]
                                            Fill a skeleton's top-level nodes from <partsDir>/<id>.json
  flowlens --version                        Print the version

Without a file, open and validate use the map saved in this project.

Options for open
  --port <number>   Port to use (default 4173; the next free one is used if it is busy)
  --no-open         Print the address but do not launch a browser
  --wait            Keep running here until you press Ctrl+C, instead of in the background
`;

/** Options that are followed by a value. */
const VALUED = ["--port", "--root", "-o"];

const NO_MAP = "There is no map in this project yet. In Claude Code, type /flowlens:map to make one.";

/** The map saved in this project, or the flow.json that earlier versions wrote. */
function defaultMap(): string | null {
  const root = findProject(process.cwd());
  if (root) return paths(root).map;
  const old = resolve("flow.json");
  return existsSync(old) ? old : null;
}

async function main(argv: string[]): Promise<number> {
  const [cmd, ...rest] = argv;
  if (!cmd || cmd === "help" || cmd === "--help" || cmd === "-h") { console.log(HELP); return cmd ? 0 : 1; }
  if (cmd === "--version" || cmd === "-v") { console.log(version); return 0; }

  const valueOf = (name: string) => { const i = rest.indexOf(name); return i >= 0 ? rest[i + 1] : undefined; };
  const given = rest.filter((a, i) => !a.startsWith("--") && !VALUED.includes(a) && !VALUED.includes(rest[i - 1]!));
  const has = (flag: string) => rest.includes(flag);
  const report = (r: { code: 0 | 1; output: string }) => { (r.code ? console.error : console.log)(r.output); return r.code; };
  const usage = (text: string) => { console.error(`Usage: flowlens ${text}`); return 1; };
  const rootArg = valueOf("--root"), root = rootArg ? resolve(rootArg) : undefined;

  // Called by Claude Code after every reply, in every project, so it must never complain.
  if (cmd === "hook") {
    try { const out = runHook(readFileSync(0, "utf8")); if (out) console.log(out); } catch { /* the map can wait */ }
    return 0;
  }

  if (cmd === "assemble") {
    const [skeleton, partsDir] = given;
    if (!skeleton || !partsDir) return usage("assemble <skeleton.json> <partsDir> [-o flow.json]");
    return report(runAssemble(resolve(skeleton), resolve(partsDir), resolve(valueOf("-o") ?? "flow.json")));
  }
  if (cmd === "save") return given[0] ? report(runSave(resolve(given[0]), root, has("--replace"))) : usage("save <flow.json> [--root dir]");

  if (cmd === "validate" || cmd === "open" || cmd === "stop") {
    const file = given[0] ? resolve(given[0]) : defaultMap();
    if (!file) { console.error(NO_MAP); return 1; }
    if (cmd === "validate") return report(runValidate(file, root));

    const portArg = valueOf("--port"), port = portArg === undefined ? 4173 : Number(portArg);
    if (!Number.isInteger(port) || port < 0 || port > 65535) { console.error(`Invalid --port: ${portArg}`); return 1; }
    const running = await findRunning(file, port || 4173);
    if (cmd === "stop") { await running?.stop(); console.log(running ? "Stopped." : "The map was not open."); return 0; }

    // Refuse a map the viewer cannot draw. One that only needs better content still opens.
    const check = runValidate(file);
    if (!check.viewable) { console.error(check.output); return 1; }
    if (check.code) console.error(`${check.output}\nOpening it anyway.\n`);
    const viewerDir = findViewerDir();
    if (!viewerDir) { console.error("The viewer is not built. In the repo, run: npm run build"); return 1; }

    const show = (url: string, how: string) => {
      console.log(`flowlens is running at ${url}\n${how} The page reloads when the map changes.`);
      if (isSavedMap(file)) console.log(runStatus(projectRoot(file), false).output);
      if (!has("--no-open")) openBrowser(url);
    };
    if (!has("--wait")) {
      // After an update of flowlens, the server from before would still show the old viewer.
      if (running && running.version !== version) await running.stop();
      const url = running?.version === version ? running.url : await startInBackground(file, port);
      show(url, "It keeps running in the background, and stops by itself half an hour after you close the page.");
      return 0;
    }
    const server = await startServer({ file, port, viewerDir, version, onStop: () => setTimeout(() => process.exit(0), 50) });
    if (process.send) { process.send({ url: server.url }); stopWhenIdle(server.viewers, () => process.exit(0)); }
    show(server.url, "Press Ctrl+C to stop.");
    return -1; // keep running
  }

  if (["status", "show", "patch", "auto", "findings"].includes(cmd)) {
    const project = findProject(root ?? process.cwd());
    if (!project) { console.error(NO_MAP); return 1; }
    if (cmd === "status") return report(runStatus(project, has("--json")));
    if (cmd === "auto") return report(runAuto(project, given[0]));
    if (cmd === "findings") {
      if (!given[0]) return usage("findings <list.json>");
      const saved = readSaved(project);
      return report("problem" in saved ? { code: 1, output: `error ${saved.problem}` } : runFindings(project, saved.doc, resolve(given[0])));
    }
    if (cmd === "show") return given.length ? report(runShow(project, given)) : usage("show <id> [id...]");
    return given[0] ? report(runPatch(project, resolve(given[0]))) : usage("patch <patch.json>");
  }

  console.error(`Unknown command: ${cmd}\n\n${HELP}`);
  return 1;
}

main(process.argv.slice(2)).then((code) => { if (code >= 0) process.exit(code); }, (e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
