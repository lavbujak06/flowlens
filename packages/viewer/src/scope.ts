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
  const trail = [{ label: doc.title, path: [] as string[] }];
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
