import type { FlowDocument, FlowNode, FlowEdge, QuizQuestion } from "@flowlens/schema";

/** What the viewer shows at one zoom level. */
export interface ScopeView {
  title: string;
  children: FlowNode[];
  edges: FlowEdge[];
  quiz: QuizQuestion[];
}

/** A path is the list of node ids you drilled through. [] is the whole document. */
export function resolveScope(doc: FlowDocument, path: string[]): { view: ScopeView; trail: { label: string; path: string[] }[] } {
  let view: ScopeView = { title: doc.title, children: doc.children, edges: doc.edges, quiz: doc.quiz };
  const trail = [{ label: doc.scope === "project" ? "Whole project" : doc.title, path: [] as string[] }];
  const walked: string[] = [];
  for (const id of path) {
    const node = view.children.find((c) => c.id === id);
    if (!node || node.kind === "module" || node.kind === "actor" || !node.children) break;
    walked.push(id);
    view = { title: node.label, children: node.children, edges: node.edges ?? [], quiz: node.quiz ?? [] };
    trail.push({ label: node.label, path: [...walked] });
  }
  return { view, trail };
}

export function canDrill(node: FlowNode): boolean {
  return node.kind !== "module" && node.kind !== "actor" && !!node.children?.length;
}

/** Ids from the top down to (and including) the node, or null if it isn't in the tree. */
export function findNodePath(nodes: FlowNode[], id: string, trail: string[] = []): string[] | null {
  for (const n of nodes) {
    if (n.id === id) return [...trail, n.id];
    if (n.kind !== "module" && n.kind !== "actor" && n.children) {
      const hit = findNodePath(n.children, id, [...trail, n.id]);
      if (hit) return hit;
    }
  }
  return null;
}

/** A question, and the level it belongs to. */
export interface PlacedQuestion { question: QuizQuestion; path: string[] }

function placedQuestions(doc: FlowDocument): PlacedQuestion[] {
  const out: PlacedQuestion[] = doc.quiz.map((question) => ({ question, path: [] }));
  const walk = (nodes: FlowNode[], path: string[]) => nodes.forEach((n) => {
    if (n.kind === "module" || n.kind === "actor") return;
    const here = [...path, n.id];
    out.push(...(n.quiz ?? []).map((question) => ({ question, path: here })));
    walk(n.children ?? [], here);
  });
  walk(doc.children, []);
  return out;
}

/** Up to five questions about a change: the ones written for it first, then others about the parts it touched. */
export function questionsAbout(doc: FlowDocument, change: { questions: string[]; parts: { id: string; what: string }[] }): PlacedQuestion[] {
  const all = placedQuestions(doc), written = new Set(change.questions), parts = new Set(change.parts.filter((p) => p.what !== "removed").map((p) => p.id));
  const first = all.filter((q) => written.has(q.question.id));
  return [...first, ...all.filter((q) => !first.includes(q) && q.question.focusNodeIds.some((id) => parts.has(id)))].slice(0, 5);
}

/** Every quiz question in the document, for the overall score. */
export const allQuestions = (doc: FlowDocument): QuizQuestion[] => placedQuestions(doc).map((q) => q.question);
