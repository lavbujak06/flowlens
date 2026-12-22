import type { FlowEdge, FlowNode } from "@flowlens/schema";
import { Icon } from "../icons";
import { arrowHead, distance, onCircle, xy, type Point } from "./geometry";
import { count, wrap } from "./text";

/** What is inside a part, or waiting in a numbered dot, without going there. */
export interface PeekView { title: string; nodes: FlowNode[]; edges: FlowEdge[]; left: number; top: number; size: number; origin: Point }

export function Peek({ view }: { view: PeekView }) {
  const { nodes, edges } = view, lines = edges.filter((e) => e.from !== e.to);
  const degree = (n: FlowNode) => lines.filter((e) => e.from === n.id || e.to === n.id).length;
  const hub = lines.length ? [...nodes].sort((a, b) => degree(b) - degree(a))[0] : undefined, around = nodes.filter((n) => n !== hub);
  const at = new Map<string, Point>();
  if (hub) at.set(hub.id, { x: 0, y: 0 });
  around.forEach((n, i) => at.set(n.id, nodes.length === 1 ? { x: 0, y: 0 } : onCircle(around.length > 7 && i % 2 ? 84 : 128, ((i + 0.5) * 360) / around.length)));

  return (
    <div className="peek" role="status" style={{ left: view.left, top: view.top, width: view.size, height: view.size, transformOrigin: `${view.origin.x}px ${view.origin.y}px` }}>
      <svg viewBox="-180 -180 360 360" aria-hidden>
        <circle className="disc-1" r={179} /><circle className="disc-0" r={72} />
        {lines.map((e) => {
          const a = at.get(e.from)!, b = at.get(e.to)!, l = distance(a, b) || 1, u = { x: ((b.x - a.x) / l) * 21, y: ((b.y - a.y) / l) * 21 };
          const from = { x: a.x + u.x, y: a.y + u.y }, to = { x: b.x - u.x, y: b.y - u.y };
          return <g key={e.id}><path className="wire" d={`M${xy(from)}L${xy(to)}`} /><path className="tip" d={arrowHead(from, to, 6, 3)} /></g>;
        })}
        {nodes.map((n) => {
          const p = at.get(n.id)!;
          return (
            <g key={n.id} className={n === hub ? "hub" : undefined} transform={`translate(${xy(p)})`}>
              <circle className="face" r={17} />
              <g transform="translate(-9 -9)"><Icon name={n.icon} size={18} /></g>
              {wrap(n.label, 15).map((l, i) => <text key={i} y={31 + i * 13} textAnchor="middle">{l}</text>)}
            </g>
          );
        })}
      </svg>
      <p><b>{view.title}</b>{count(nodes.length, "part")} inside</p>
    </div>
  );
}
