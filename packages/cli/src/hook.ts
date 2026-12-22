import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { fingerprint } from "./files.js";
import { findProject, paths, readJson, writeFile, writeJson } from "./project.js";
import type { Result } from "./save.js";
import { describe, getStatus, isCurrent, readSaved, type Status } from "./status.js";

export const WHEN = ["each-reply", "on-commit", "off"] as const;
export type When = (typeof WHEN)[number];

const readWhen = (root: string): When => {
  const set = (readJson(paths(root).settings) as { update?: When } | undefined)?.update;
  return set && WHEN.includes(set) ? set : "each-reply";
};

export function runAuto(root: string, when: string | undefined): Result {
  if (when === undefined) return { code: 0, output: `The map is updated: ${readWhen(root)}. Choose from ${WHEN.join(", ")}.` };
  if (!WHEN.includes(when as When)) return { code: 1, output: `error "${when}" is not a choice. Use ${WHEN.join(", ")}.` };
  writeJson(paths(root).settings, { update: when });
  return { code: 0, output: { "each-reply": "Claude will update the map after a reply that changes mapped code.", "on-commit": "Claude will update the map once changed code has been committed.", off: "Claude will only update the map when asked." }[when as When] };
}

/** More than this is probably another branch or a big merge, and costs enough that the user should decide. */
const MOST = 6;

/** Leaves out changes that are not committed yet. */
function committedOnly(root: string, s: Status): Status {
  let dirty: Set<string>;
  try {
    // Entries look like "XY path". Paths are given from the top of the repo, so ask from there.
    const top = execFileSync("git", ["rev-parse", "--show-prefix"], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    dirty = new Set(execFileSync("git", ["status", "--porcelain", "-z", "--untracked-files=all", "--no-renames", "."], { cwd: root, encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] })
      .split("\0").filter(Boolean).map((l) => l.slice(3)).map((p) => (p.startsWith(top) ? p.slice(top.length) : p)));
  } catch { return { parts: [], newFiles: [], findings: [], arrows: [] }; }
  const inFolder = (f: string) => dirty.has(f) || [...dirty].some((d) => d.startsWith(`${f}/`));
  return { ...s, parts: s.parts.filter((p) => ![...p.changed, ...p.gone].some(inFolder)), newFiles: s.newFiles.filter((f) => !dirty.has(f)) };
}

/**
 * Runs each time Claude finishes a reply. Prints nothing unless the map needs work, uses no AI itself,
 * and asks at most once for the same state of the code, so it can never keep Claude going in circles.
 */
export function runHook(stdin: string): string {
  let event: { cwd?: string; stop_hook_active?: boolean; permission_mode?: string };
  try { event = JSON.parse(stdin); } catch { return ""; }
  // Claude is already carrying on because of a hook, or is only planning.
  if (!event || event.stop_hook_active || event.permission_mode === "plan") return "";
  const root = findProject(event.cwd ?? process.cwd());
  if (!root) return "";
  const when = readWhen(root), saved = when === "off" ? null : readSaved(root);
  if (!saved || "problem" in saved) return "";
  let status = getStatus(root, saved.doc);
  if (status && when === "on-commit") status = committedOnly(root, status);
  if (!status || isCurrent(status)) return "";

  const files = [...new Set([...status.parts.flatMap((p) => [...p.changed, ...p.gone]), ...status.newFiles])].sort();
  const state = createHash("sha256").update(files.map((f) => `${f}:${fingerprint(root, f)}`).join("\n")).digest("hex").slice(0, 12);
  if ((readJson(paths(root).asked) as { state?: string } | undefined)?.state === state) return "";
  writeFile(paths(root).ignore, "*\n");
  writeJson(paths(root).asked, { state });

  const big = status.parts.length > MOST || status.newFiles.length > MOST * 3;
  const say = big
    ? `The flowlens map of this project is behind the code: ${status.parts.length} parts are out of date and ${status.newFiles.length} new files are not on it. That is a lot at once, so do not update it now. Tell the user in one sentence, and that they can type /flowlens:update when they want it done.`
    : `The code behind the flowlens map of this project changed:\n${describe(status)}\nBring the map up to date now with the flowlens:update skill. Then finish with one short sentence saying what changed on the map. Do not repeat your last answer.`;
  return JSON.stringify({ hookSpecificOutput: { hookEventName: "Stop", additionalContext: say } });
}
