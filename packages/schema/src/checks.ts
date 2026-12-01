import type { FlowDocument, FlowNode, QuizQuestion, FlowEdge } from "./types.js";

export interface Issue {
  level: "error" | "warning";
  path: string;
  message: string;
}

export const MAX_DEPTH = 6;

/** Heuristic: text fields must describe code in words, never contain code. */
const CODE_PATTERNS: [RegExp, string][] = [
  [/```/, "code fence"],
  [/=>/, "arrow function"],
  [/\bfunction\s*\(/, "function definition"],
  [/^\s*(import|export|const|let|var)\s+[\w{*]/m, "code statement"],
  [/\{[^}]*:[^}]*\}/, "object literal"],
  [/;\s*$[\s\S]*;\s*$/m, "multiple lines ending in a semicolon"],
];

export function looksLikeCode(s: string): string | null {
  for (const [re, name] of CODE_PATTERNS) if (re.test(s)) return name;
  return null;
}

function checkText(value: string, path: string, issues: Issue[]) {
  const hit = looksLikeCode(value);
  if (hit) issues.push({ level: "error", path, message: `looks like source code (${hit}); describe it in plain words instead` });
}

function checkQuiz(quiz: QuizQuestion[], childIds: Set<string>, path: string, issues: Issue[]) {
  quiz.forEach((q, i) => {
    const p = `${path}.quiz[${i}]`;
    if (!q.options.some((o) => o.id === q.answerId))
      issues.push({ level: "error", path: `${p}.answerId`, message: `answerId "${q.answerId}" is not one of the option ids` });
    const ids = q.options.map((o) => o.id);
    if (new Set(ids).size !== ids.length)
      issues.push({ level: "error", path: `${p}.options`, message: "option ids must be unique" });
    q.focusNodeIds.forEach((id, j) => {
      if (!childIds.has(id))
        issues.push({ level: "error", path: `${p}.focusNodeIds[${j}]`, message: `"${id}" is not a node in this level` });
    });
    [q.prompt, q.explanation, ...q.options.map((o) => o.text)].forEach((t) => checkText(t, p, issues));
  });
}

function checkEdges(edges: FlowEdge[], childIds: Set<string>, path: string, issues: Issue[]) {
  const hasOrder = edges.some((e) => e.order !== undefined);
  edges.forEach((e, i) => {
    const p = `${path}.edges[${i}]`;
    for (const end of ["from", "to"] as const) {
      if (!childIds.has(e[end]))
        issues.push({ level: "error", path: `${p}.${end}`, message: `"${e[end]}" is not a node in the same level as this edge` });
    }
    if (hasOrder && e.order === undefined && !e.condition)
      issues.push({ level: "warning", path: p, message: "edge has no order while others in this level do" });
    checkText(e.label, `${p}.label`, issues);
  });
}

/** Cross-checks that JSON Schema cannot express. Run after the Zod schema passes. */
export function crossCheck(doc: FlowDocument): Issue[] {
  const issues: Issue[] = [];
  const seen = new Map<string, string>();
  const nodeIds = new Set<string>();

  const claim = (id: string, path: string) => {
    const prev = seen.get(id);
    if (prev) issues.push({ level: "error", path, message: `duplicate id "${id}" (also used at ${prev})` });
    else seen.set(id, path);
  };

  const walkScope = (
    scope: { children?: FlowNode[]; edges?: FlowEdge[]; quiz?: QuizQuestion[] },
    path: string,
    depth: number,
  ) => {
    const children = scope.children ?? [];
    const childIds = new Set(children.map((c) => c.id));
    if (depth > MAX_DEPTH)
      issues.push({ level: "error", path, message: `tree is deeper than ${MAX_DEPTH} levels; group nodes more coarsely` });
    checkEdges(scope.edges ?? [], childIds, path, issues);
    checkQuiz(scope.quiz ?? [], childIds, path, issues);
    (scope.edges ?? []).forEach((e, i) => claim(e.id, `${path}.edges[${i}]`));
    (scope.quiz ?? []).forEach((q, i) => claim(q.id, `${path}.quiz[${i}]`));

    children.forEach((n, i) => {
      const p = `${path}.children[${i}]`;
      claim(n.id, p);
      nodeIds.add(n.id);
      Object.values(n.inspector).forEach((t) => checkText(t, `${p}.inspector`, issues));
      checkText(n.label, `${p}.label`, issues);
      if (n.kind === "module" || n.kind === "actor") return;
      if (n.children) {
        if (!n.edges || n.edges.length === 0)
          issues.push({ level: "error", path: p, message: `"${n.id}" has children but no edges between them` });
        if (!n.quiz || n.quiz.length < 2)
          issues.push({ level: "error", path: p, message: `"${n.id}" has children, so it needs at least 2 quiz questions for its level` });
        walkScope(n, p, depth + 1);
      }
    });
  };

  walkScope(doc, "$", 1);

  doc.vulnerabilities.forEach((v, i) => {
    const p = `$.vulnerabilities[${i}]`;
    claim(v.id, p);
    if (!nodeIds.has(v.nodeId))
      issues.push({ level: "error", path: `${p}.nodeId`, message: `"${v.nodeId}" is not a node in the tree` });
    [v.title, v.whatIsWrong, v.whyDangerous, v.howToFix].forEach((t) => checkText(t, p, issues));
  });

  // A quiz where one option position holds most answers can be passed by always picking it.
  const positions: number[] = [];
  const collect = (scope: { children?: FlowNode[]; quiz?: QuizQuestion[] }) => {
    (scope.quiz ?? []).forEach((q) => positions.push(q.options.findIndex((o) => o.id === q.answerId)));
    (scope.children ?? []).forEach((c) => { if (c.kind !== "module" && c.kind !== "actor") collect(c); });
  };
  collect(doc);
  if (positions.length >= 6) {
    const counts = new Map<number, number>();
    positions.forEach((p) => counts.set(p, (counts.get(p) ?? 0) + 1));
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0] ?? [0, 0];
    const [pos, n] = top;
    if (n / positions.length > 0.5)
      issues.push({ level: "warning", path: "$.quiz", message: `${n} of ${positions.length} quiz answers are option ${pos + 1}; shuffle which option is correct so the quiz cannot be passed by always picking the same one` });
  }

  (doc.notMapped ?? []).forEach((m, i) => {
    checkText(m.name, `$.notMapped[${i}].name`, issues);
    checkText(m.reason, `$.notMapped[${i}].reason`, issues);
  });

  return issues;
}
