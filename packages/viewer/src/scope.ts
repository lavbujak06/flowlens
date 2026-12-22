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

/** Every quiz question in the document, for the overall score. */
export function allQuestions(doc: FlowDocument): QuizQuestion[] {
  const out: QuizQuestion[] = [...doc.quiz];
  const walk = (nodes: FlowNode[]) => {
    for (const n of nodes) {
      if (n.kind === "module" || n.kind === "actor") continue;
      out.push(...(n.quiz ?? []));
      if (n.children) walk(n.children);
    }
  };
  walk(doc.children);
  return out;
}
