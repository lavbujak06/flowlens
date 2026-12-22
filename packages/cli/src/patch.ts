import { readFileSync } from "node:fs";
import { validateFlow, type FlowDocument, type FlowEdge, type FlowNode, type QuizQuestion } from "@flowlens/schema";
import { fingerprint, sourceFiles, tidy } from "./files.js";
import { allNodes, filesOf, readFindings } from "./project.js";
import { byFolder, givesAway, record, writeFindings, writeMap, type Result } from "./save.js";
import { coveredBy, describe, getStatus, isCurrent, listOthers, readMade, readSaved } from "./status.js";
import { formatIssues, missingFileIssues } from "./validate.js";

/** A small set of changes to a saved map. Everything it does not mention stays exactly as it was. */
interface Patch {
  /** Parts, arrows or questions, by id. Only the fields given are replaced. */
  update?: ({ id: string } & Record<string, unknown>)[];
  /** New parts, arrows or questions. `to` is the part they go inside, or "top". */
  add?: { to: string; node?: unknown; edge?: unknown; question?: unknown }[];
  /** Ids of parts, arrows, questions or findings. */
  remove?: string[];
  /** Parts that were read again and are still right. */
  checked?: string[];
  /** New files that do not need a place on the map. */
  ignore?: string[];
}
const KEYS = ["update", "add", "remove", "checked", "ignore"];

interface Level { id: string; children: FlowNode[]; edges: FlowEdge[]; quiz: QuizQuestion[] }

/** Every level of the map, with lists that can be changed in place. */
function levelsOf(doc: FlowDocument): Level[] {
  const inner = allNodes(doc).filter((n) => n.kind !== "module" && n.kind !== "actor" && n.children).map((n) => {
    const b = n as unknown as Level;
    b.edges ??= []; b.quiz ??= [];
    return b;
  });
  return [Object.assign(doc as unknown as Level, { id: "top" }), ...inner];
}

export function runPatch(root: string, input: string): Result {
  const saved = readSaved(root), made = readMade(root);
  if ("problem" in saved) return fail(saved.problem);
  if (!made) return fail("flowlens/files.json is missing or broken. Bring it back from git, or make a new map");
  let patch: Patch;
  try { patch = JSON.parse(readFileSync(input, "utf8")); } catch (e) { return fail(`cannot read ${input}: ${(e as Error).message}`); }
  const extra = Object.keys(patch ?? {}).filter((k) => !KEYS.includes(k));
  if (!patch || typeof patch !== "object" || Array.isArray(patch) || extra.length) return fail(`a patch is an object with only ${KEYS.join(", ")}${extra.length ? `; found ${extra.join(", ")}` : ""}`);
  for (const k of KEYS) if ((patch as any)[k] !== undefined && !Array.isArray((patch as any)[k])) return fail(`"${k}" must be a list`);

  const doc: FlowDocument = JSON.parse(JSON.stringify(saved.doc)), problems: string[] = [], notes: string[] = [];
  const wasMapped = allNodes(doc).flatMap(filesOf).map(tidy), touched = new Set(patch.checked ?? []);
  let findings = readFindings(root);

  for (const { id, ...fields } of patch.update ?? []) {
    const item = levelsOf(doc).flatMap((l): any[] => [...l.children, ...l.edges, ...l.quiz]).find((x) => x.id === id);
    if (!item) { problems.push(`update: there is no "${id}" on the map`); continue; }
    const { inspector, ...rest } = fields as { inspector?: object };
    Object.assign(item, rest);
    if (inspector) item.inspector = { ...item.inspector, ...inspector };
    if (item.inspector) touched.add(id);
  }
  for (const { to, node, edge, question } of patch.add ?? []) {
    let level = levelsOf(doc).find((l) => l.id === to);
    if (!level) {
      // The first things to go inside a part turn it into a level of its own.
      const host = allNodes(doc).find((n) => n.id === to);
      if (!host || host.kind === "module" || host.kind === "actor") { problems.push(`add: "${to}" is not a part that can have others inside; use "top" or the id of a system, feature or step`); continue; }
      Object.assign(host, { children: [], edges: [], quiz: [] });
      level = host as unknown as Level;
    }
    if (node) { level.children.push(node as FlowNode); collect([node as FlowNode]).forEach((id) => touched.add(id)); }
    if (edge) level.edges.push(edge as FlowEdge);
    if (question) level.quiz.push(question as QuizQuestion);
    if (!node && !edge && !question) problems.push(`add: give a node, an edge or a question to put in "${to}"`);
  }
  for (const id of patch.remove ?? []) {
    let found = findings.some((f) => f.id === id);
    findings = findings.filter((f) => f.id !== id);
    for (const l of levelsOf(doc)) for (const list of [l.children, l.edges, l.quiz] as { id: string }[][]) {
      const at = list.findIndex((x) => x.id === id);
      if (at < 0) continue;
      list.splice(at, 1);
      found = true;
      // Arrows to a part that is gone go with it.
      if (list === l.children) for (const e of l.edges.filter((e) => e.from === id || e.to === id)) { l.edges.splice(l.edges.indexOf(e), 1); notes.push(`also removed the arrow "${e.label}" (${e.from} to ${e.to})`); }
    }
    if (!found) problems.push(`remove: there is no "${id}" on the map or in the findings`);
  }
  if (problems.length) return fail(problems.join("\nerror "));

  delete (doc as Partial<Level>).id;
  doc.generatedAt = new Date().toISOString().slice(0, 10);
  const check = validateFlow(doc);
  if (!check.doc || !check.ok) return { code: 1, output: `${formatIssues(check.issues.filter((i) => i.level === "error"))}\n\nThe map was not changed. Fix the patch and run it again.` };

  const nodes = allNodes(check.doc), ids = new Set(nodes.map((n) => n.id)), covered = coveredBy(check.doc);
  const strangers = [...touched].filter((id) => !ids.has(id));
  if (strangers.length) return fail(`checked: there is no ${strangers.map((s) => `"${s}"`).join(", ")} on the map`);
  const parts = Object.fromEntries(nodes.filter((n) => filesOf(n).length).map((n) => [n.id, touched.has(n.id) ? record(root, filesOf(n)) : made.parts[n.id] ?? {}]));
  // A file that a part used to stand for was left out on purpose, so it is not new.
  const present = new Set(sourceFiles(root).filter((f) => fingerprint(root, f) !== null));
  const others = [...listOthers(made), ...(patch.ignore ?? []).map(tidy), ...wasMapped].filter((f) => present.has(f) && !covered(f));
  const next = { parts, others: byFolder(others) };

  const kept = findings.filter((f) => ids.has(f.nodeId));
  if (kept.length !== readFindings(root).length) writeFindings(root, kept);
  writeMap(root, check.doc, next);

  const status = getStatus(root, check.doc)!, changed = new Set([...touched, ...(patch.update ?? []).map((u) => u.id), ...(patch.remove ?? [])]);
  const issues = [...check.issues, ...missingFileIssues(check.doc, root), ...givesAway(check.doc, kept)];
  // Warnings about the rest of the map were there before and are not this patch's work.
  const mine = issues.filter((i) => i.level === "warning" && [...changed].some((id) => i.message.includes(`"${id}"`) || i.path.startsWith(`${id}.`) || pathOf(check.doc!, id).some((p) => i.path === p || i.path.startsWith(`${p}.`))));
  return {
    code: 0,
    output: [
      `Updated the map (${changed.size} item${changed.size === 1 ? "" : "s"}). ${isCurrent(status) ? "It is up to date." : `Still out of date:\n${describe(status)}`}`,
      ...notes, ...(mine.length ? [formatIssues(mine)] : []),
    ].join("\n"),
  };
}

const fail = (why: string): Result => ({ code: 1, output: `error ${why}` });
const collect = (nodes: FlowNode[]) => allNodes({ children: nodes }).map((n) => n.id);

/** Where a part is in the document, in the form the checks use. */
function pathOf(doc: FlowDocument, id: string): string[] {
  const walk = (nodes: FlowNode[], at: string): string[] => nodes.flatMap((n, i) => {
    const p = `${at}.children[${i}]`;
    return n.id === id ? [p, `${p}.inspector`] : n.kind === "module" || n.kind === "actor" ? [] : walk(n.children ?? [], p);
  });
  return walk(doc.children, "$");
}

/** Everything an update of these parts could need, so that nobody has to read the whole map. */
export function runShow(root: string, ids: string[]): Result {
  const saved = readSaved(root);
  if ("problem" in saved) return fail(saved.problem);
  const levels = levelsOf(saved.doc), out: unknown[] = [];
  for (const id of ids) {
    const level = levels.find((l) => id === "top" || l.children.some((c) => c.id === id));
    if (!level) return fail(`there is no "${id}" on the map`);
    const names = level.children.map((c) => `${c.id} (${c.label})`);
    if (id === "top") { out.push({ level: "top", parts: names, edges: level.edges, quiz: level.quiz }); continue; }
    const { children, edges: _, quiz: __, ...part } = level.children.find((c) => c.id === id)! as FlowNode & Partial<Level>;
    out.push({
      part: children ? { ...part, inside: children.map((c) => `${c.id} (${c.label})`) } : part,
      in: level.id,
      besides: names.filter((n) => !n.startsWith(`${id} (`)),
      edges: level.edges.filter((e) => e.from === id || e.to === id),
      quiz: level.quiz.filter((q) => q.focusNodeIds.includes(id)),
    });
  }
  return { code: 0, output: out.map((o) => JSON.stringify(o, null, 1)).join("\n") };
}
