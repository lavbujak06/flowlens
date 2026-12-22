import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import type { FlowDocument, FlowEdge, FlowNode, Vulnerability } from "@flowlens/schema";

/** Saved with the code, so it can be pushed: the map, what it was made from, and a picture for GitHub. */
export const MAP_DIR = "flowlens";
/** Stays on this computer: security findings and working notes. */
export const PRIVATE_DIR = ".flowlens";

export const paths = (root: string) => ({
  map: join(root, MAP_DIR, "map.json"),
  files: join(root, MAP_DIR, "files.json"),
  picture: join(root, MAP_DIR, "map.svg"),
  readme: join(root, MAP_DIR, "README.md"),
  settings: join(root, MAP_DIR, "settings.json"),
  findings: join(root, PRIVATE_DIR, "findings.json"),
  asked: join(root, PRIVATE_DIR, "asked.json"),
  changes: join(root, PRIVATE_DIR, "changes.json"),
  ignore: join(root, PRIVATE_DIR, ".gitignore"),
});

/** The project a map file describes. Both flowlens folders sit at the top of the project. */
export function projectRoot(file: string): string {
  const dir = dirname(resolve(file)), saved = basename(dir) === MAP_DIR && basename(file) === "map.json";
  return saved || basename(dir) === PRIVATE_DIR ? dirname(dir) : dir;
}

/** True for the map saved in a repo, which has its findings in a separate file. */
export const isSavedMap = (file: string) => resolve(file) === paths(projectRoot(file)).map;

/** Looks for a saved map in this folder and the ones above it, so it works from anywhere in a project. */
export function findProject(from: string): string | null {
  for (let dir = resolve(from); ; dir = dirname(dir)) {
    if (existsSync(paths(dir).map)) return dir;
    if (dir === dirname(dir)) return null;
  }
}

export function readJson(file: string): unknown {
  try { return JSON.parse(readFileSync(file, "utf8")); } catch { return undefined; }
}

/** Replaces the file in one step, so nothing ever reads half of it. */
export function writeFile(file: string, content: string) {
  mkdirSync(dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.tmp`;
  writeFileSync(temp, content);
  renameSync(temp, file);
}

export const writeJson = (file: string, value: unknown) => writeFile(file, `${JSON.stringify(value, null, 2)}\n`);

export interface Finding extends Vulnerability {
  /** The files it was found in, as they were then. */
  seen?: Record<string, string>;
}

export interface Security {
  /** When the last security check finished. Left out when there has not been one. */
  checked?: string;
  findings: Finding[];
}

export function readSecurity(root: string): Security {
  const saved = readJson(paths(root).findings) as Partial<Security> | undefined;
  return { ...(typeof saved?.checked === "string" && { checked: saved.checked }), findings: Array.isArray(saved?.findings) ? saved.findings : [] };
}

export const readFindings = (root: string) => readSecurity(root).findings;

export function allNodes(doc: Pick<FlowDocument, "children">): FlowNode[] {
  const out: FlowNode[] = [];
  const walk = (nodes: FlowNode[]) => nodes.forEach((n) => { out.push(n); if (n.kind !== "module" && n.kind !== "actor") walk(n.children ?? []); });
  walk(doc.children);
  return out;
}

/** Every arrow of the map, at every level. */
export const allEdges = (doc: Pick<FlowDocument, "children" | "edges">): FlowEdge[] =>
  [...doc.edges, ...allNodes(doc).flatMap((n) => (n.kind === "module" || n.kind === "actor" ? [] : n.edges ?? []))];

export const today = () => new Date().toISOString().slice(0, 10);

export const filesOf = (node: FlowNode): string[] => (node.kind === "actor" ? [] : node.files ?? []);

/** The map as JSON, with the private findings added when it is the one saved in the repo. */
export function readMap(file: string): unknown {
  const map = JSON.parse(readFileSync(file, "utf8")) as FlowDocument;
  if (!isSavedMap(file) || !Array.isArray(map?.children)) return map;
  // A finding about a part that is gone has nowhere to go on the map.
  const ids = new Set(allNodes(map).map((n) => n.id)), { checked, findings } = readSecurity(projectRoot(file));
  return { ...map, ...(checked && { securityChecked: checked }), vulnerabilities: findings.filter((f) => ids.has(f.nodeId)).map(({ seen: _, ...f }) => f) };
}
