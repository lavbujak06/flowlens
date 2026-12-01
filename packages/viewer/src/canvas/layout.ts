import dagre from "@dagrejs/dagre";
import type { FlowNode, FlowEdge } from "@flowlens/schema";

export const NODE_W = 240;
export const NODE_H = 84;

/** The agent never supplies positions. Each level is laid out left to right here. */
export function layoutScope(nodes: FlowNode[], edges: FlowEdge[]) {
  const g = new dagre.graphlib.Graph({ multigraph: true });
  g.setGraph({ rankdir: "LR", nodesep: 70, ranksep: 120, marginx: 24, marginy: 24 });
  g.setDefaultEdgeLabel(() => ({}));
  nodes.forEach((n) => g.setNode(n.id, { width: NODE_W, height: NODE_H }));
  // Give each edge label room so dagre pushes ranks apart instead of letting labels sit on nodes.
  edges.forEach((e) => g.setEdge(e.from, e.to, { width: Math.min(e.label.length, 34) * 6.5 + 28, height: 22, labelpos: "c" }, e.id));
  dagre.layout(g);
  const pos = new Map<string, { x: number; y: number }>();
  nodes.forEach((n) => {
    const p = g.node(n.id);
    pos.set(n.id, { x: p.x - NODE_W / 2, y: p.y - NODE_H / 2 });
  });
  return pos;
}
