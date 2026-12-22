import { posix } from "node:path";
import { validateFlow, type FlowDocument } from "@flowlens/schema";
import { fingerprint, mentions, sourceFiles, tidy } from "./files.js";
import { allEdges, allNodes, filesOf, paths, readFindings, readJson } from "./project.js";

/** flowlens/files.json: what the map was made from. Only this command writes it. */
export interface Made {
  /** For each part, its files and their fingerprints when the part was last checked. */
  parts: Record<string, Record<string, string>>;
  /** Files that were there but that no part covers, by folder. Anything else is new. */
  others: Record<string, string[]>;
}

export interface OldPart { id: string; label: string; changed: string[]; gone: string[] }
export interface Status {
  parts: OldPart[];
  /** Files added since the map was made that no part covers. */
  newFiles: string[];
  /** Findings whose code has changed since. */
  findings: string[];
  /** Arrows whose proof is no longer in the code. */
  arrows: string[];
}

export function readMade(root: string): Made | null {
  const made = readJson(paths(root).files) as Made | undefined;
  return made && typeof made.parts === "object" && typeof made.others === "object" ? made : null;
}

export const listOthers = (made: Made) => Object.entries(made.others).flatMap(([dir, names]) => names.map((n) => posix.join(dir, n)));

/** True when a part names this file, or a folder it is in. */
export function coveredBy(doc: Pick<FlowDocument, "children">): (path: string) => boolean {
  const named = new Set(allNodes(doc).flatMap(filesOf).map(tidy));
  return (path) => {
    for (let p = path; p !== "."; p = posix.dirname(p)) if (named.has(p)) return true;
    return named.has(".");
  };
}

/** Compares the code with what the map was made from. Uses no AI. Null when there is nothing to compare with. */
export function getStatus(root: string, doc: FlowDocument): Status | null {
  const made = readMade(root);
  if (!made) return null;
  const cache = new Map<string, string | null>();
  const now = (file: string) => { if (!cache.has(file)) cache.set(file, fingerprint(root, file)); return cache.get(file)!; };

  const parts = allNodes(doc).flatMap((node): OldPart[] => {
    const before = made.parts[node.id] ?? {}, files = filesOf(node);
    const gone = files.filter((f) => now(f) === null && before[f] !== "missing");
    const changed = files.filter((f) => now(f) !== null && now(f) !== before[f]);
    return gone.length + changed.length ? [{ id: node.id, label: node.label, changed, gone }] : [];
  });
  const covered = coveredBy(doc), known = new Set(listOthers(made));
  return {
    parts,
    newFiles: sourceFiles(root).filter((f) => !known.has(f) && !covered(f) && now(f) !== null),
    findings: readFindings(root).filter((f) => Object.entries(f.seen ?? {}).some(([file, was]) => (now(file) ?? "missing") !== was)).map((f) => f.id),
    arrows: allEdges(doc).filter((e) => e.proof && !mentions(root, e.proof.file, e.proof.text)).map((e) => e.id),
  };
}

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
export const isCurrent = (s: Status) => !s.parts.length && !s.newFiles.length;

export function headline(s: Status): string {
  const said = [s.parts.length && `${count(s.parts.length, "part")} out of date`, s.newFiles.length && `${count(s.newFiles.length, "new file")} not on the map`].filter(Boolean);
  return said.length ? said.join(", ") : "Up to date";
}

export function describe(s: Status, most = Infinity): string {
  const list = (names: string[], more = 20) => names.slice(0, more).join(", ") + (names.length > more ? ` and ${names.length - more} more` : "");
  const lines = s.parts.slice(0, most).map((p) =>
    `- ${p.id} (${p.label}): ${[p.changed.length && `${list(p.changed)} changed`, p.gone.length && `${list(p.gone)} no longer exists`].filter(Boolean).join("; ")}`);
  if (s.parts.length > most) lines.push(`- and ${s.parts.length - most} more`);
  if (s.newFiles.length) lines.push(`- new files that no part covers: ${list(s.newFiles)}`);
  if (s.arrows.length) lines.push(`- arrows whose proof is no longer in the code: ${list(s.arrows)}`);
  return lines.join("\n");
}

/** Reads the saved map, or says in one line why it cannot be used. */
export function readSaved(root: string): { doc: FlowDocument } | { problem: string } {
  const json = readJson(paths(root).map);
  if (json === undefined) return { problem: `cannot read ${paths(root).map}. If git left conflict marks in the flowlens folder, keep one side of every file in it, then run flowlens status` };
  const r = validateFlow(json);
  return r.doc && r.viewable ? { doc: r.doc } : { problem: `${paths(root).map} is not valid. Run flowlens validate to see why` };
}

export function runStatus(root: string, asJson: boolean): { code: 0 | 1; output: string } {
  const saved = readSaved(root);
  if ("problem" in saved) return { code: 1, output: `error ${saved.problem}` };
  const status = getStatus(root, saved.doc);
  if (!status) return { code: 1, output: `error ${paths(root).files} is missing or broken, so there is nothing to compare the code with. Bring it back from git, or make a new map` };
  if (asJson) return { code: 0, output: JSON.stringify(status, null, 2) };
  const old = status.findings.length ? `\n${count(status.findings.length, "security finding")} may be out of date: ${status.findings.join(", ")}` : "";
  return { code: 0, output: `${headline(status)}.${isCurrent(status) && !status.arrows.length ? "" : `\n${describe(status)}`}${old}` };
}
