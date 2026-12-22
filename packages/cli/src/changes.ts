import type { FlowDocument, FlowEdge, FlowNode, QuizQuestion } from "@flowlens/schema";
import { allEdges, allNodes, filesOf, paths, readJson, today, writeFile, writeJson } from "./project.js";

/** One text on the map that says something else now. */
export interface Rewritten { field: string; before: string; after: string }
export interface ChangedPart { id: string; label: string; what: "new" | "changed" | "removed"; texts: Rewritten[] }

/** .flowlens/changes.json: what the last update did to the map, for "what did my last prompt change?". */
export interface Changes {
  date: string;
  /** Claude's own sentence about it. */
  say?: string;
  parts: ChangedPart[];
  /** Arrows that came or went, in words. */
  arrows: { what: "new" | "removed"; text: string }[];
  /** Questions that are new or were rewritten. */
  questions: string[];
}

const byId = <T extends { id: string }>(items: T[]) => new Map(items.map((i) => [i.id, i]));
const questionsOf = (doc: FlowDocument): QuizQuestion[] =>
  [...doc.quiz, ...allNodes(doc).flatMap((n) => (n.kind === "module" || n.kind === "actor" ? [] : n.quiz ?? []))];

function rewritten(a: FlowNode, b: FlowNode): Rewritten[] {
  const fields: [string, string, string][] = [
    ["label", a.label, b.label],
    ...(["summary", "dataIn", "rule", "dataOut", "onFailure"] as const).map((f): [string, string, string] => [f, a.inspector[f], b.inspector[f]]),
    ["files", filesOf(a).join(", "), filesOf(b).join(", ")],
  ];
  return fields.filter(([, x, y]) => x !== y).map(([field, before, after]) => ({ field, before, after }));
}

/** Compares two versions of the map. Null when they say the same. */
export function compare(before: FlowDocument, after: FlowDocument): Omit<Changes, "date" | "say"> | null {
  const was = byId(allNodes(before)), is = byId(allNodes(after)), arrowsWere = byId(allEdges(before)), arrowsAre = byId(allEdges(after)), asked = byId(questionsOf(before));
  const parts: ChangedPart[] = [
    ...[...is.values()].flatMap((n): ChangedPart[] => {
      const old = was.get(n.id), texts = old ? rewritten(old, n) : [];
      return !old ? [{ id: n.id, label: n.label, what: "new", texts }] : texts.length ? [{ id: n.id, label: n.label, what: "changed", texts }] : [];
    }),
    ...[...was.values()].filter((n) => !is.has(n.id)).map((n): ChangedPart => ({ id: n.id, label: n.label, what: "removed", texts: [] })),
  ];
  const inWords = (e: FlowEdge, nodes: Map<string, FlowNode>) => `${e.label}, from ${nodes.get(e.from)?.label ?? e.from} to ${nodes.get(e.to)?.label ?? e.to}`;
  const same = (a: FlowEdge, b: FlowEdge | undefined) => !!b && a.from === b.from && a.to === b.to && a.label === b.label;
  const arrows: Changes["arrows"] = [
    ...[...arrowsAre.values()].filter((e) => !same(e, arrowsWere.get(e.id))).map((e) => ({ what: "new" as const, text: inWords(e, is) })),
    ...[...arrowsWere.values()].filter((e) => !same(e, arrowsAre.get(e.id))).map((e) => ({ what: "removed" as const, text: inWords(e, was) })),
  ];
  const questions = questionsOf(after).filter((q) => JSON.stringify(q) !== JSON.stringify(asked.get(q.id))).map((q) => q.id);
  return parts.length || arrows.length || questions.length ? { parts, arrows, questions } : null;
}

/** An update that found nothing to rewrite leaves the last real change in place. */
export function recordChanges(root: string, before: FlowDocument, after: FlowDocument, say?: string) {
  const changes = compare(before, after);
  if (!changes) return;
  writeFile(paths(root).ignore, "*\n");
  writeJson(paths(root).changes, { date: today(), ...(say && { say }), ...changes });
}

export function readChanges(root: string): Changes | null {
  const saved = readJson(paths(root).changes) as Changes | undefined;
  return saved && Array.isArray(saved.parts) && Array.isArray(saved.arrows) && Array.isArray(saved.questions) ? saved : null;
}
