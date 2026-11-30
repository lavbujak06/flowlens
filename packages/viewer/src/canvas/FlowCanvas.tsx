import { useMemo } from "react";
import { ReactFlow, Background, Controls, Handle, Position, MarkerType, type Node, type Edge, type NodeProps } from "@xyflow/react";
import type { FlowNode, FlowEdge } from "@flowlens/schema";
import { Icon } from "../icons";
import { layoutScope, NODE_W, NODE_H } from "./layout";
import { canDrill } from "../scope";

const KIND_LABEL: Record<FlowNode["kind"], string> = {
  actor: "Outside", system: "System", feature: "Feature", step: "Step", module: "File",
};

type NodeData = { node: FlowNode; drillable: boolean; selected: boolean };

function FlowNodeView({ data }: NodeProps<Node<NodeData>>) {
  const { node, drillable, selected } = data;
  return (
    <div style={{ width: NODE_W, height: NODE_H }}
      className={`flex items-center gap-3 rounded-xl border bg-white px-3 shadow-sm cursor-pointer ${selected ? "border-slate-900 ring-2 ring-slate-900/20" : drillable ? "border-slate-400 hover:border-slate-700" : "border-slate-200 hover:border-slate-400"}`}>
      <Handle type="target" position={Position.Left} className="!bg-slate-400" />
      <div className="text-slate-600"><Icon name={node.icon} /></div>
      <div className="min-w-0">
        <div className="truncate text-sm font-semibold">{node.label}</div>
        <div className="text-[11px] uppercase tracking-wide text-slate-400">
          {KIND_LABEL[node.kind]}{drillable ? " · has inside" : ""}
        </div>
      </div>
      <Handle type="source" position={Position.Right} className="!bg-slate-400" />
      {/* Bottom handles carry "loop back" edges so they route under the nodes. */}
      <Handle id="back-out" type="source" position={Position.Bottom} className="!bg-slate-400" />
      <Handle id="back-in" type="target" position={Position.Bottom} className="!bg-slate-400" />
    </div>
  );
}

const nodeTypes = { flow: FlowNodeView };

export function FlowCanvas({ children, edges, selectedId, onSelect, onDrill }: {
  children: FlowNode[]; edges: FlowEdge[]; selectedId: string | null;
  onSelect: (id: string | null) => void; onDrill: (id: string) => void;
}) {
  const { rfNodes, rfEdges } = useMemo(() => {
    const pos = layoutScope(children, edges);
    const rfNodes: Node<NodeData>[] = children.map((n) => ({
      id: n.id, type: "flow", position: pos.get(n.id)!,
      data: { node: n, drillable: canDrill(n), selected: n.id === selectedId },
    }));
    let backCount = 0;
    const rfEdges: Edge[] = edges.map((e) => {
      const back = pos.get(e.to)!.x <= pos.get(e.from)!.x;
      return {
      id: e.id, source: e.from, target: e.to,
      ...(back ? { type: "smoothstep", sourceHandle: "back-out", targetHandle: "back-in", pathOptions: { offset: 30 + 26 * backCount++ } } : {}),
      label: [e.order ? `${e.order}` : null, e.label, e.condition ? `(${e.condition})` : null].filter(Boolean).join(" · "),
      animated: true,
      style: { strokeWidth: 1.6, stroke: "#64748b", strokeDasharray: e.style === "async" ? "6 4" : undefined },
      labelStyle: { fontSize: 11, fill: "#334155" },
      labelBgStyle: { fill: "#f8fafc" },
      markerEnd: { type: MarkerType.ArrowClosed, color: "#64748b" },
      };
    });
    return { rfNodes, rfEdges };
  }, [children, edges, selectedId]);

  return (
    <ReactFlow nodes={rfNodes} edges={rfEdges} nodeTypes={nodeTypes} fitView fitViewOptions={{ padding: 0.2 }}
      nodesDraggable={false} onNodeClick={(_, n) => onSelect(n.id)}
      onNodeDoubleClick={(_, n) => { if ((n.data as NodeData).drillable) onDrill(n.id); }}
      onPaneClick={() => onSelect(null)}
      zoomOnDoubleClick={false} nodesConnectable={false} proOptions={{ hideAttribution: true }}>
      <Background color="#e2e8f0" gap={20} />
      <Controls showInteractive={false} />
    </ReactFlow>
  );
}
