import type { FlowDocument, FlowNode, QuizQuestion, FlowEdge } from "./types.js";

export interface Issue {
  level: "error" | "warning";
  path: string;
  message: string;
  /** The map needs fixing but can still be drawn, so opening an existing map is not blocked by it. */
  quality?: true;
}

export const MAX_DEPTH = 6;

/** Shapes that only appear in real code. These are errors. */
const CODE_PATTERNS: [RegExp, string][] = [
  [/```/, "code fence"],
  [/\)\s*=>|=>\s*[{(]|\b\w+\s*=>\s*\w+[.(+*]/, "arrow function"],
  [/\bfunction\s*\w*\s*\([^)]*\)\s*\{|\bfunction\(/, "function definition"],
  [/^\s*(export\s+)?(const|let|var)\s+[\w{[][^=\n]*=/m, "variable declaration"],
  [/^\s*import\s+(['"{*]|[\w,{}*\s]+\sfrom\s+['"])/m, "import statement"],
  [/^\s*export\s+(default\s+(function|class|async)\b|(async\s+)?function\s+\w+\s*\(|class\s+\w+\s*\{|\{|\*)/m, "export statement"],
  [/\{\s*["']?\w+["']?\s*:[^}]*\}/, "object literal"],
  [/;\s*$[\s\S]*;\s*$/m, "multiple lines ending in a semicolon"],
  [/\bif\s*\(.*(===|!==|==|!=|&&|\|\||[<>]=?).*\)|\bif\s*\(.+\)\s*(\{|return\b|throw\b)/, "if statement"],
  [/^\s*def\s+\w+\s*\(.*\)\s*(->.*)?:/m, "function definition"],
  [/\bSELECT\s+[\s\S]+?\sFROM\s+\w|\bINSERT\s+INTO\s+\w|\bUPDATE\s+\w+\s+SET\s+\w|\bDELETE\s+FROM\s+\w/, "SQL query"],
];

/** Shapes that are usually code but can turn up in an ordinary sentence. These are warnings. */
const DOUBTFUL_PATTERNS: [RegExp, string][] = [
  [/=>/, "an arrow symbol"],
  [/===|!==|&&|\|\|/, "a code operator"],
  [/\b\w+\.\w+\([^)]*\)/, "a function call"],
  [/\b(req|res|ctx|process|self|this)\.[a-z]\w*/, "a code variable"],
];

const firstMatch = (s: string, patterns: [RegExp, string][]) => patterns.find(([re]) => re.test(s))?.[1] ?? null;

export const looksLikeCode = (s: string): string | null => firstMatch(s, CODE_PATTERNS);

/** Null when the text is plain, or when it is certain enough for looksLikeCode to report it. */
export const mightBeCode = (s: string): string | null => (looksLikeCode(s) ? null : firstMatch(s, DOUBTFUL_PATTERNS));

function checkText(value: string, path: string, issues: Issue[]) {
  const hit = looksLikeCode(value);
  if (hit) { issues.push({ level: "error", quality: true, path, message: `looks like source code (${hit}); describe it in plain words instead` }); return; }
  const maybe = mightBeCode(value);
  if (maybe) issues.push({ level: "warning", path, message: `may be source code (contains ${maybe}); if it is, describe it in plain words instead` });
}

const normalized = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ").replace(/[.!?]+$/, "");

const LETTER_REFERENCE = /\b(option|answer|choice)s? \(?[A-D]\b|\b(all|none|both|either) of the (above|below)\b|\bthe (first|second|third|fourth|last) (option|answer|choice)\b/i;

function checkQuiz(quiz: QuizQuestion[], childIds: Set<string>, path: string, issues: Issue[]) {
  quiz.forEach((q, i) => {
    const p = `${path}.quiz[${i}]`;
    if (!q.options.some((o) => o.id === q.answerId))
      issues.push({ level: "error", path: `${p}.answerId`, message: `answerId "${q.answerId}" is not one of the option ids` });
    const ids = q.options.map((o) => o.id);
    if (new Set(ids).size !== ids.length)
      issues.push({ level: "error", path: `${p}.options`, message: "option ids must be unique" });
    const texts = q.options.map((o) => normalized(o.text));
    if (new Set(texts).size !== texts.length)
      issues.push({ level: "error", quality: true, path: `${p}.options`, message: "two options say the same thing; every option must be different" });
    if ([q.explanation, ...q.options.map((o) => o.text)].some((t) => LETTER_REFERENCE.test(t)))
      issues.push({ level: "warning", path: p, message: "refers to an option by its letter or position, but the viewer shuffles options; say what the option says instead" });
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

/** True when the right answer is longer than every other option. */
export function answerIsLongest(q: QuizQuestion): boolean {
  const right = q.options.find((o) => o.id === q.answerId);
  return !!right && q.options.every((o) => o === right || o.text.length < right.text.length);
}

/** Every node must take part in the flow. A node nothing touches tells the reader nothing about how it fits in. */
function checkConnected(children: FlowNode[], edges: FlowEdge[], path: string, issues: Issue[]) {
  // A level with no edges at all is one problem, not one per node. Nested levels already report it.
  if (edges.length === 0) {
    if (path === "$") issues.push({ level: "error", quality: true, path: "$.edges", message: "the top level has no edges; show what its parts hand to each other" });
    return;
  }
  const touched = new Set(edges.filter((e) => e.from !== e.to).flatMap((e) => [e.from, e.to]));
  children.forEach((c, i) => {
    if (!touched.has(c.id))
      issues.push({ level: "error", quality: true, path: `${path}.children[${i}]`, message: `"${c.id}" is not connected to anything in its level; add the edge it takes part in, or move it to notMapped` });
  });
}

/** Warn about explanations too thin to teach anything: a couple of words, or the same words on several nodes. */
function checkFiller(nodes: { node: FlowNode; path: string }[], issues: Issue[]) {
  const seen = new Map<string, string[]>();
  for (const { node, path } of nodes) {
    if (node.kind === "actor") continue;
    for (const field of ["summary", "rule"] as const) {
      const value = node.inspector[field];
      if (value.trim().split(/\s+/).length < 3)
        issues.push({ level: "warning", path: `${path}.inspector.${field}`, message: `"${value}" is too short to explain anything; say what really happens` });
      const key = `${field}:${normalized(value)}`;
      seen.set(key, [...(seen.get(key) ?? []), node.id]);
    }
  }
  for (const [key, ids] of seen) {
    if (ids.length < 3) continue;
    const field = key.slice(0, key.indexOf(":"));
    issues.push({ level: "warning", path: "$", message: `${ids.length} nodes have the same ${field} (${ids.join(", ")}); describe what each one does` });
  }
}

/** Words a beginner is unlikely to know. They are fine to use once the map explains them. */
const JARGON = ["api", "async", "authentication", "authorization", "backoff", "bcrypt", "boolean", "buffer", "cache", "callback", "cookie", "cors", "cron", "csrf", "daemon", "debounce", "deserialize", "endpoint", "environment variable", "foreign key", "graphql", "hash", "hashed", "header", "hydration", "idempotent", "json", "jwt", "middleware", "migration", "mutex", "namespace", "null", "oauth", "orm", "parse", "payload", "polling", "promise", "proxy", "queue", "regex", "rpc", "salt", "schema", "sdk", "serialize", "session", "singleton", "ssr", "stream", "token", "transaction", "webhook", "websocket"];

const escaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Finds any of these words, also in the plural. The longest one wins, so "session cookie" goes before "session". */
export function wordFinder(words: string[]): RegExp | null {
  if (!words.length) return null;
  const list = [...words].sort((a, b) => b.length - a.length).map(escaped).join("|");
  return new RegExp(`(?<![\\p{L}\\p{N}])(${list})(?:e?s)?(?![\\p{L}\\p{N}])`, "giu");
}

function checkWords(doc: FlowDocument, nodes: { node: FlowNode }[], issues: Issue[]) {
  const words = doc.words ?? [], known = new Set(words.map((w) => normalized(w.word)));
  words.forEach((w, i) => checkText(w.means, `$.words[${i}].means`, issues));
  if (known.size !== words.length) issues.push({ level: "error", quality: true, path: "$.words", message: "the same word is explained twice" });
  const finder = wordFinder([...JARGON, ...words.map((w) => w.word)])!, missing = new Set<string>();
  for (const { node } of nodes) for (const text of Object.values(node.inspector))
    for (const hit of text.matchAll(finder)) { const word = hit[1]!.toLowerCase(); if (!known.has(word)) missing.add(word); }
  if (missing.size) issues.push({ level: "warning", path: "$.words", message: `a beginner may not know: ${[...missing].sort().join(", ")}. Use a plainer word, or explain it in "words"` });
}

/** A story moves along arrows, so each stop needs one to somewhere the story has been. The viewer leaves out a story that breaks this. */
function checkStories(doc: FlowDocument, claim: (id: string, path: string) => void, issues: Issue[]) {
  const top = new Set(doc.children.map((c) => c.id));
  doc.stories?.forEach((s, i) => {
    const path = `$.stories[${i}]`, been = new Set<string>();
    claim(s.id, path);
    checkText(s.name, `${path}.name`, issues);
    s.steps.forEach(({ at, say }, j) => {
      const p = `${path}.steps[${j}]`;
      checkText(say, `${p}.say`, issues);
      if (!top.has(at)) issues.push({ level: "error", quality: true, path: `${p}.at`, message: `"${at}" is not a top-level part` });
      else if (j && at === s.steps[j - 1]!.at) issues.push({ level: "error", quality: true, path: `${p}.at`, message: `the story is already at "${at}"; put both sentences in one step` });
      else if (j && doc.edges.length && !doc.edges.some((e) => (e.from === at && been.has(e.to)) || (e.to === at && been.has(e.from))))
        issues.push({ level: "error", quality: true, path: `${p}.at`, message: `no arrow joins "${at}" to a part this story has been at; follow the arrows, or add the missing one` });
      been.add(at);
    });
  });
}

/** Cross-checks that JSON Schema cannot express. Run after the Zod schema passes. */
export function crossCheck(doc: FlowDocument): Issue[] {
  const issues: Issue[] = [];
  const seen = new Map<string, string>();
  const nodeIds = new Set<string>();
  const allNodes: { node: FlowNode; path: string }[] = [], allEdges: FlowEdge[] = [];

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
    allEdges.push(...(scope.edges ?? []));
    checkConnected(children, scope.edges ?? [], path, issues);
    checkQuiz(scope.quiz ?? [], childIds, path, issues);
    (scope.edges ?? []).forEach((e, i) => claim(e.id, `${path}.edges[${i}]`));
    (scope.quiz ?? []).forEach((q, i) => claim(q.id, `${path}.quiz[${i}]`));

    children.forEach((n, i) => {
      const p = `${path}.children[${i}]`;
      claim(n.id, p);
      nodeIds.add(n.id);
      allNodes.push({ node: n, path: p });
      Object.values(n.inspector).forEach((t) => checkText(t, `${p}.inspector`, issues));
      checkText(n.label, `${p}.label`, issues);
      if (n.kind === "module" || n.kind === "actor") return;
      if (!n.children && !n.files)
        issues.push({ level: "warning", path: p, message: `"${n.id}" has nothing inside and names no files, so nobody can tell when it is out of date; add the files it stands for` });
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
  checkFiller(allNodes, issues);
  checkWords(doc, allNodes, issues);
  checkStories(doc, claim, issues);
  const unproven = allEdges.filter((e) => !e.proof).map((e) => e.id);
  if (unproven.length) issues.push({ level: "warning", path: "$.edges", message: `${unproven.length} of ${allEdges.length} arrows have no proof (${unproven.join(", ")}); give the file where each handoff happens and a name to look for in it` });

  doc.vulnerabilities.forEach((v, i) => {
    const p = `$.vulnerabilities[${i}]`;
    claim(v.id, p);
    if (!nodeIds.has(v.nodeId))
      issues.push({ level: "error", path: `${p}.nodeId`, message: `"${v.nodeId}" is not a node in the tree` });
    [v.title, v.whatIsWrong, v.whyDangerous, v.howToFix].forEach((t) => checkText(t, p, issues));
  });

  // Option order does not matter, because the viewer shuffles it. Length does: a reader can spot the longest.
  const questions: QuizQuestion[] = [];
  const collect = (scope: { children?: FlowNode[]; quiz?: QuizQuestion[] }) => {
    questions.push(...(scope.quiz ?? []));
    (scope.children ?? []).forEach((c) => { if (c.kind !== "module" && c.kind !== "actor") collect(c); });
  };
  collect(doc);
  const longest = questions.filter(answerIsLongest);
  if (questions.length >= 6 && longest.length / questions.length > 0.5)
    issues.push({ level: "warning", path: "$.quiz", message: `the right answer is the longest option in ${longest.length} of ${questions.length} questions, so the quiz can be passed by picking the longest; make the wrong options as long and detailed as the right one (${longest.map((q) => q.id).join(", ")})` });

  (doc.notMapped ?? []).forEach((m, i) => {
    checkText(m.name, `$.notMapped[${i}].name`, issues);
    checkText(m.reason, `$.notMapped[${i}].reason`, issues);
  });

  return issues;
}
