import { execFileSync } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { posix, relative } from "node:path";
import { VulnerabilitySchema, validateFlow, type FlowDocument, type Issue } from "@flowlens/schema";
import { drawPicture } from "@flowlens/viewer/picture";
import { changedAt, fingerprint, sourceFiles, tidy } from "./files.js";
import { PRIVATE_DIR, allNodes, filesOf, paths, projectRoot, readJson, readSecurity, today, writeFile, writeJson, type Finding, type Security } from "./project.js";
import { coveredBy, type Made } from "./status.js";
import { codeIssues, formatIssues } from "./validate.js";

export interface Result { code: 0 | 1; output: string }

/** "missing" also counts as a known state: a part that names a file that never existed is not out of date. */
export const record = (root: string, files: string[]) => Object.fromEntries(files.map((f) => [f, fingerprint(root, f) ?? "missing"]));

export function byFolder(files: string[]): Made["others"] {
  const out: Made["others"] = {};
  [...new Set(files)].sort().forEach((f) => (out[posix.dirname(f)] ??= []).push(posix.basename(f)));
  return out;
}

/** One line per part and per folder, so a change shows up as a short diff. */
function madeAsText({ parts, others }: Made): string {
  const block = (o: object) => { const rows = Object.entries(o).map(([k, v]) => `    ${JSON.stringify(k)}: ${JSON.stringify(v)}`); return rows.length ? `{\n${rows.join(",\n")}\n  }` : "{}"; };
  return `{\n  "about": "Written by flowlens. It remembers which code the map was made from.",\n  "parts": ${block(parts)},\n  "others": ${block(others)}\n}\n`;
}

/** Words that tell a stranger where the way in is. */
const TELLS = /\b(vulnerab\w*|exploit\w*|insecure\w*|attackers?|security (hole|flaw|issue|problem|bug)s?|(not|never|n't) (checked|check|verified|verify|validated|validate|protected)|no (auth\w*|check|validation|protection|permission check)|without (checking|verifying|validating|a check|logging in|signing in|permission)|(anyone|anybody|any user) (can|could|who|with))\b/i;

/** The map can be public, so it must not give away a finding that nobody has fixed yet. */
export function givesAway(doc: FlowDocument, findings: Finding[]): Issue[] {
  const open = new Set(findings.map((f) => f.nodeId));
  return allNodes(doc).filter((n) => open.has(n.id)).flatMap((n) => Object.entries(n.inspector).flatMap(([field, text]) => {
    const hit = text.match(TELLS);
    return hit ? [{ level: "warning" as const, path: `${n.id}.${field}`, message: `says "${hit[0]}" about a part with an open security finding. This text can end up on GitHub, so say what the part does without pointing at the problem` }] : [];
  }));
}

/** Writes everything that goes with the code, and nothing that should not. */
export function writeMap(root: string, doc: FlowDocument, made: Made) {
  const p = paths(root), { vulnerabilities: _, securityChecked: __, ...map } = doc;
  writeJson(p.map, map);
  writeFile(p.files, madeAsText(made));
  writeFile(p.picture, drawPicture(doc.children, doc.edges, `Map of ${doc.project.name}`));
  writeFile(p.readme, readmeFor(doc));
}

export function writeSecurity(root: string, security: Security) {
  // The folder ignores itself, so the project's own .gitignore does not have to change.
  writeFile(paths(root).ignore, "*\n");
  writeJson(paths(root).findings, security);
}

/** Git keeps following a file it already knows, whatever .gitignore says. */
export function trackedPrivately(root: string): string[] {
  try { return execFileSync("git", ["ls-files", PRIVATE_DIR], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).split("\n").filter(Boolean); }
  catch { return []; }
}

function readmeFor(doc: FlowDocument): string {
  const plain = (s: string) => s.replace(/\s+/g, " ").replace(/[\\`*_[\]<>|#~]/g, "\\$&");
  return `# How ${plain(doc.project.name)} works

![The main parts of ${plain(doc.project.name)} and what they hand to each other](map.svg)

${doc.children.map((n) => `- **${plain(n.label)}**: ${plain(n.inspector.summary)}`).join("\n")}

This is the top level of a map made with [flowlens](https://github.com/lavbujak06/flowlens). To look inside each part and take the quiz, install flowlens in Claude Code and ask it to "open my flowlens map".
`;
}

/** Splits a finished map into the part that goes with the code and the findings that stay here. */
export function runSave(file: string, givenRoot?: string, replace = false): Result {
  let raw: unknown;
  try { raw = JSON.parse(readFileSync(file, "utf8")); }
  catch (e) { return { code: 1, output: `error cannot read ${file}: ${(e as Error).message}` }; }
  const root = givenRoot ?? projectRoot(file), check = validateFlow(raw), doc = check.doc;
  if (!doc || !check.ok) return { code: 1, output: `${formatIssues(check.issues.filter((i) => i.level === "error"))}\n\nNothing was saved. Fix the errors and run save again.` };

  const old = readJson(paths(root).map) as Partial<FlowDocument> | undefined;
  if (old?.scope === "project" && doc.scope === "feature" && !replace)
    return { code: 1, output: `error this map covers one feature, and it would replace the map of the whole project. Nothing was saved. Show it with: flowlens open ${tidy(relative(root, file))}` };

  const written = changedAt("/", file);
  const parts = Object.fromEntries(allNodes(doc).filter((n) => filesOf(n).length).map((n) => {
    const seen = record(root, filesOf(n));
    // Code that changed after the map was written has not been read, so the part is not up to date.
    for (const f of filesOf(n)) if (changedAt(root, f) > written + 1000) seen[f] = "changed later";
    return [n.id, seen];
  }));
  const covered = coveredBy(doc), ids = new Set(allNodes(doc).map((n) => n.id));
  // A map without a finished check says nothing about security, so what is already here stays.
  const before = readSecurity(root), security: Security = doc.securityChecked || doc.vulnerabilities.length
    ? { checked: doc.securityChecked ?? doc.generatedAt, findings: doc.vulnerabilities.map((v) => ({ ...v, seen: record(root, v.files) })) }
    : { ...before, findings: before.findings.filter((f) => ids.has(f.nodeId)) };
  const { findings } = security;

  writeSecurity(root, security);
  rmSync(paths(root).changes, { force: true });
  writeMap(root, doc, { parts, others: byFolder(sourceFiles(root).filter((f) => !covered(f))) });

  const issues = [...check.issues, ...codeIssues(doc, root), ...givesAway(doc, findings)], tracked = trackedPrivately(root), p = paths(root);
  const at = (f: string) => tidy(relative(root, f));
  return {
    code: 0,
    output: [
      `Saved the map in ${at(p.map)}, with a picture of it in ${at(p.readme)}. The flowlens folder can be committed.`,
      security.checked ? savedFindings(root, findings) : "Security has not been checked. That is a separate job, for when the user asks.",
      ...warnTracked(tracked),
      ...(issues.length ? [formatIssues(issues)] : []),
    ].join("\n"),
  };
}

const savedFindings = (root: string, findings: Finding[]) =>
  `${findings.length} security finding${findings.length === 1 ? "" : "s"} saved in ${tidy(relative(root, paths(root).findings))}, which git ignores.`;
const warnTracked = (tracked: string[]) =>
  tracked.length ? [`warning git already follows ${tracked.join(", ")}, so it would still be pushed. Ask the user before running: git rm -r --cached ${PRIVATE_DIR}`] : [];

/** Replaces the findings with the result of a new security check. The map itself stays as it is. */
export function runFindings(root: string, doc: FlowDocument, file: string): Result {
  let raw: unknown;
  try { raw = JSON.parse(readFileSync(file, "utf8")); }
  catch (e) { return { code: 1, output: `error cannot read ${file}: ${(e as Error).message}` }; }
  if (!Array.isArray(raw)) return { code: 1, output: "error the file must be a list of findings. An empty list means the check found nothing" };
  const ids = new Set(allNodes(doc).map((n) => n.id)), findings: Finding[] = [], problems: string[] = [];
  raw.forEach((entry, i) => {
    const r = VulnerabilitySchema.safeParse(entry);
    if (!r.success) problems.push(...r.error.issues.map((e) => `[${i}].${e.path.join(".")}: ${e.message}`));
    else if (!ids.has(r.data.nodeId)) problems.push(`[${i}].nodeId: there is no "${r.data.nodeId}" on the map`);
    else if (findings.some((f) => f.id === r.data.id)) problems.push(`[${i}].id: "${r.data.id}" is used twice`);
    else findings.push({ ...r.data, seen: record(root, r.data.files) });
  });
  if (problems.length) return { code: 1, output: `${problems.map((p) => `error ${p}`).join("\n")}\n\nNothing was saved. Fix the list and run it again.` };
  writeSecurity(root, { checked: today(), findings });
  const issues = [...givesAway(doc, findings), ...codeIssues({ ...doc, children: [], edges: [], vulnerabilities: findings }, root)];
  return { code: 0, output: [savedFindings(root, findings), ...warnTracked(trackedPrivately(root)), ...(issues.length ? [formatIssues(issues)] : [])].join("\n") };
}
