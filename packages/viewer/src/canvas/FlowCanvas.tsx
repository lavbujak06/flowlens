import { useEffect, useMemo } from "react";
import { ReactFlow, Background, useReactFlow, BackgroundVariant, Controls, Handle, Position, MarkerType, type Node, type Edge, type NodeProps } from "@xyflow/react";
import type { FlowNode, FlowEdge } from "@flowlens/schema";
import { Icon } from "../icons";
import { layoutScope, NODE_W, NODE_H } from "./layout";
import { canDrill } from "../scope";

const KIND_LABEL: Record<FlowNode["kind"], string> = {
  actor: "Outside", system: "System", feature: "Feature", step: "Step", module: "File",
};

type NodeData = { node: FlowNode; drillable: boolean; selected: boolean; flagged: boolean; highlight: "right" | "wrong" | null };

function FlowNodeView({ data }: NodeProps<Node<NodeData>>) {
  const { node, drillable, selected, flagged, highlight } = data;
  return (
    <div
      className={`glass relative flex cursor-pointer items-center gap-3 rounded-xl px-3 ${selected ? "glass-selected" : highlight ? "fl-pulse" : "glass-hover"}`}
      style={{ width: NODE_W, height: NODE_H, ...(highlight ? { borderColor: highlight === "right" ? "var(--good)" : "var(--bad)", color: highlight === "right" ? "var(--good)" : "var(--bad)" } : {}) }}>
      <Handle type="target" position={Position.Left} />
      <div className="neon-text"><Icon name={node.icon} /></div>
      {flagged && <span title="Security finding here" aria-label="Security finding here" className="absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold text-black" style={{ background: "var(--danger)", boxShadow: "0 0 12px var(--danger)" }}>!</span>}
      <div className="min-w-0">
        <div title={node.label} className="line-clamp-2 break-words text-sm font-semibold leading-tight tracking-wide text-[var(--ink)]">{node.label}</div>
        <div className="label-caps">
          {KIND_LABEL[node.kind]}{drillable ? " · zoom" : ""}
        </div>
      </div>
      <Handle type="source" position={Position.Right} />
      {/* Bottom handles carry "loop back" edges so they route under the nodes. */}
      <Handle id="back-out" type="source" position={Position.Bottom} />
      <Handle id="back-in" type="target" position={Position.Bottom} />
    </div>
  );
}

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

const nodeTypes = { flow: FlowNodeView };

/** The first click of a double-click opens the panel. Moving the map before the second click would make it miss. */
const REFIT_DELAY = 350;

/** The side panel shrinks the canvas, so re-fit the diagram when it opens or closes. */
function RefitOnPanelChange({ open }: { open: boolean }) {
  const { fitView } = useReactFlow();
  useEffect(() => {
    const t = setTimeout(() => fitView({ padding: 0.2, duration: 250 }), REFIT_DELAY);
    return () => clearTimeout(t);
  }, [open, fitView]);
  return null;
}

export function FlowCanvas({ children, edges, selectedId, flagged, highlight, onSelect, onDrill }: {
  children: FlowNode[]; edges: FlowEdge[]; selectedId: string | null; flagged: Set<string>; highlight: Record<string, "right" | "wrong">;
  onSelect: (id: string | null) => void; onDrill: (id: string) => void;
}) {
  const { rfNodes, rfEdges } = useMemo(() => {
    const pos = layoutScope(children, edges);
    const rfNodes: Node<NodeData>[] = children.map((n) => ({
      id: n.id, type: "flow", position: pos.get(n.id)!,
      data: { node: n, drillable: canDrill(n), selected: n.id === selectedId, flagged: flagged.has(n.id), highlight: highlight[n.id] ?? null },
    }));
    let backCount = 0;
    const rfEdges: Edge[] = edges.map((e) => {
      const back = pos.get(e.to)!.x <= pos.get(e.from)!.x;
      return {
      id: e.id, source: e.from, target: e.to,
      ...(back ? { type: "smoothstep", sourceHandle: "back-out", targetHandle: "back-in", pathOptions: { offset: 30 + 26 * backCount++ } } : {}),
      label: clip([e.order ? `${e.order}` : null, e.label, e.condition ? `(${e.condition})` : null].filter(Boolean).join(" · "), 44),
      animated: true,
      style: { strokeWidth: 1.6, stroke: "#2ee6ff", strokeDasharray: e.style === "async" ? "6 4" : undefined },
      labelStyle: { fontSize: 11 },
      labelBgStyle: { fill: "#04090d", fillOpacity: 0.92, stroke: "rgba(46,230,255,0.25)" },
      labelBgPadding: [6, 3] as [number, number],
      labelBgBorderRadius: 4,
      markerEnd: { type: MarkerType.ArrowClosed, color: "#2ee6ff" },
      };
    });
    return { rfNodes, rfEdges };
  }, [children, edges, selectedId, flagged, highlight]);

  return (
    <ReactFlow nodes={rfNodes} edges={rfEdges} nodeTypes={nodeTypes} fitView fitViewOptions={{ padding: 0.2 }}
      nodesDraggable={false} onNodeClick={(_, n) => onSelect(n.id)}
      onNodeDoubleClick={(_, n) => { if ((n.data as NodeData).drillable) onDrill(n.id); }}
      onPaneClick={() => onSelect(null)}
      zoomOnDoubleClick={false} nodesConnectable={false} proOptions={{ hideAttribution: true }}>
      <Background variant={BackgroundVariant.Lines} color="rgba(46,230,255,0.07)" gap={40} lineWidth={1} />
      <Controls showInteractive={false} />
      <RefitOnPanelChange open={selectedId !== null} />
    </ReactFlow>
  );
}
