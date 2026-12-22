import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { FlowEdge, FlowNode } from "@flowlens/schema";
import { Icon, Mark } from "../icons";
import { canDrill } from "../scope";
import { dialMarks, lengthOf, segments } from "./geometry";
import { FOLD_ABOVE, drawLine, isFold, layoutMap } from "./layout";
import { createLensMap, type Arrival, type LensMap, type MapState } from "./lensMap";
import { Peek, type PeekView } from "./Peek";
import { nameList, wrap } from "./text";

/** How long to press on a touch screen before the peek opens. */
const HOLD = 380;

interface Props {
  nodes: FlowNode[];
  edges: FlowEdge[];
  selectedId: string | null;
  flagged: Set<string>;
  seen: Set<string>;
  /** Parts whose code changed after the map was made, or that have such a part inside. */
  old: Set<string>;
  /** In the quiz: the parts a question was about, and whether it was answered right. */
  highlight: Record<string, "right" | "wrong">;
  panelOpen: boolean;
  /** The parts a story comes past, while one is playing. */
  story: string[] | null;
  /** The level was reached with the keyboard, so carry on from there. */
  takeFocus: boolean;
  arrival: Arrival;
  onOpen: (node: FlowNode) => void;
  onInfo: (id: string) => void;
  onClear: () => void;
  onUp: () => void;
  onHover: (id: string | null) => void;
}

/** One level of the map. Remount it (with a key) for another level. */
export const MapCanvas = forwardRef<LensMap | null, Props>(function MapCanvas(props, ref) {
  const { nodes, edges, selectedId, flagged, seen, old, highlight, panelOpen, arrival } = props;
  const box = useRef<HTMLDivElement>(null), map = useRef<LensMap | null>(null);
  const layout = useMemo(() => layoutMap(nodes, edges), [nodes, edges]);
  const latest = useRef(props);
  latest.current = props;

  const state: MapState = { selected: selectedId, marked: props.story ?? Object.keys(highlight), panelOpen, telling: !!props.story };
  const stateKey = JSON.stringify(state);

  useLayoutEffect(() => {
    const made = createLensMap(box.current!, { nodes, edges, layout, state, arrival }, {
      onHover: (id) => latest.current.onHover(id),
      onScrollInto: (id) => { const n = nodes.find((x) => x.id === id); if (n) latest.current.onOpen(n); },
      onScrollOut: () => latest.current.onUp(),
    });
    map.current = made;
    return () => { made.destroy(); map.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- state is passed on by the effect below
  }, [nodes, edges, layout, arrival]);
  useEffect(() => { map.current?.update(state); }, [stateKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useImperativeHandle(ref, () => map.current!, [nodes, edges, layout, arrival]);

  const peek = usePeek(box, map, nodes, edges);
  const big = nodes.length > FOLD_ABOVE;

  useEffect(() => {
    if (!props.takeFocus) return;
    const timer = setTimeout(() => {
      const from = arrival?.how === "out" ? arrival.from : layout.hub ?? nodes[0]!.id;
      box.current?.querySelector<HTMLElement>(`.label[data-node="${from}"] .label-text`)?.focus();
    }, 80);
    return () => clearTimeout(timer);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- only when the level comes on screen

  const click = (e: React.MouseEvent) => {
    if (props.story) return;
    const id = (e.target as Element).closest<HTMLElement | SVGElement>("[data-node]")?.dataset.node;
    if (!id) props.onClear();
    else if (isFold(id)) map.current?.unfold(id);
    else props.onOpen(nodes.find((n) => n.id === id)!);
  };

  return (
    <div className={`map${peek ? " peeking" : ""}`}>
      <div ref={box} className="scene" onClick={click}>
        <Drawing nodes={nodes} edges={edges} layout={layout} selectedId={selectedId} flagged={flagged} seen={seen} old={old} highlight={highlight} />
        <div className="labels">
          {nodes.map((n) => (
            <div key={n.id} className="label name" data-node={n.id} data-mark={highlight[n.id]} data-selected={n.id === selectedId || undefined}>
              <button className="label-text" aria-label={`${n.label}${canDrill(n) ? ", go inside" : ", read about it"}${flagged.has(n.id) ? ", has a security finding" : ""}${old.has(n.id) ? ", out of date" : ""}`}>
                {wrap(n.label, 18).map((l, i) => <span key={i}>{l}</span>)}
              </button>
              <button className="label-info" aria-label={`About ${n.label}`} onClick={(e) => { e.stopPropagation(); props.onInfo(n.id); }}><Mark name="info" /></button>
            </div>
          ))}
          {layout.folds.map((f) => {
            const names = nameList(f.parts.map((id) => nodes.find((n) => n.id === id)!.label));
            return (
              <div key={f.id} className="label name fold" data-node={f.id}>
                <button className="label-text" aria-label={`${names}, zoom in to see them`}>{wrap(names, 26).map((l, i) => <span key={i}>{l}</span>)}</button>
              </div>
            );
          })}
          {edges.map((e) => (
            <div key={e.id} className="label line" data-edge-label={e.id}>
              {wrap(e.condition ? `${e.label} (${e.condition})` : e.label, 24).map((l, i) => <span key={i}>{i === 0 && e.order ? <b>{e.order} </b> : null}{l}</span>)}
            </div>
          ))}
        </div>
      </div>
      <div className="zoom">
        <button aria-label="Zoom in" onClick={() => map.current?.zoom("in")}><Mark name="plus" /></button>
        <button aria-label="Zoom out" onClick={() => map.current?.zoom("out")}><Mark name="minus" /></button>
        <button aria-label="Fit the whole map" onClick={() => map.current?.zoom("fit")}><Mark name="fit" /></button>
      </div>
      {peek && <Peek view={peek} />}
      {big && <p className="sr-only">Some small parts are folded into numbered dots. Zoom in to see them.</p>}
    </div>
  );
});

/** The picture itself. Positions here are the unfolded ones; createLensMap moves things from there. */
function Drawing({ nodes, edges, layout, selectedId, flagged, seen, old, highlight }: Pick<Props, "nodes" | "edges" | "selectedId" | "flagged" | "seen" | "old" | "highlight"> & { layout: ReturnType<typeof layoutMap> }) {
  const { size, ring, hub, places } = layout, big = nodes.length > FOLD_ABOVE, rim = Math.max(24, ring * 0.07);
  const icon = Math.round(size * 0.74), badge = size * 0.76;
  // Data moves at the same pace on every line, so long lines carry more of it.
  const lines = useMemo(() => {
    return edges.map((e, i) => {
      const l = drawLine(places[e.from]!, places[e.to]!, { startGap: size, endGap: size, ...layout.bends[e.id]! });
      const length = Math.max(20, lengthOf(l.points)), n = Math.max(1, Math.round(length / (big ? 190 : 110))), seconds = length / 44;
      return { edge: e, path: l.path, seconds, starts: Array.from({ length: n }, (_, j) => (-seconds * (j + ((i * 0.37) % 1))) / n) };
    });
  }, [edges, layout, places, size, big]);

  return (
    <svg className="world" aria-hidden>
      {layout.discs.map((r, i) => <circle key={i} className={`disc-${Math.min(3, layout.discs.length - 1 - i)}`} r={r} />)}
      {layout.orbits.map((r) => <circle key={r} className="orbit" r={r} />)}
      <circle className="metal" r={ring + rim / 2} strokeWidth={rim} />
      <circle className="lip" r={ring} /><circle className="lip" r={ring + rim} />
      <path className="dial" d={dialMarks(ring + rim, 180, rim * 0.22, 5, rim * 0.36)} />
      {lines.map(({ edge, path, seconds, starts }) => (
        <g key={edge.id} data-edge={edge.id}>
          <path className="wire" d={path} strokeDasharray={edge.style === "async" ? "4 5" : undefined} />
          <path className="tip" />
          {starts.map((begin, j) => (
            <g key={j} className="run"><circle r={big ? 2.8 : 4} /><animateMotion dur={`${seconds.toFixed(2)}s`} begin={`${begin.toFixed(2)}s`} repeatCount="indefinite" path={path} /></g>
          ))}
        </g>
      ))}
      {layout.folds.map((f) => (
        <g key={f.id} className="part fold" data-node={f.id} data-id={f.id}><circle className="hit" r={30} /><circle className="face" r={17} /><text y={5} textAnchor="middle">{`+${f.parts.length}`}</text></g>
      ))}
      {nodes.map((n) => (
        <g key={n.id} className={n.id === hub ? "part hub" : "part"} data-node={n.id} data-id={n.id}
          data-selected={n.id === selectedId || undefined} data-flagged={flagged.has(n.id) || undefined} data-seen={seen.has(n.id) || undefined} data-old={old.has(n.id) || undefined} data-mark={highlight[n.id]}>
          <circle className="hit" r={size + 12} />
          <circle className="face" r={size} />
          <circle className="old" r={size + 7} />
          {canDrill(n) && n.kind !== "module" && n.kind !== "actor" && segments(size, n.children!.length).map((d, i) => <path key={i} className="rim" d={d} />)}
          <g transform={`translate(${-icon / 2} ${-icon / 2})`}><Icon name={n.icon} size={icon} /></g>
          <circle className="flag" cx={badge} cy={-badge} r={big ? 4 : 5.5} />
          <g className="been" transform={`translate(${badge} ${badge}) scale(${size / 24})`}><circle r={6.5} /><path d="M-2.8 .2L-.8 2.2 2.9-2" /></g>
        </g>
      ))}
      <g className="walker"><circle className="halo" r={13} /><circle r={6} /></g>
    </svg>
  );
}

/** Hold space over a part, or press and hold it on a touch screen, to see inside without going there. */
function usePeek(box: React.RefObject<HTMLDivElement>, map: React.RefObject<LensMap | null>, nodes: FlowNode[], edges: FlowEdge[]): PeekView | null {
  const [view, setView] = useState<PeekView | null>(null);
  useEffect(() => {
    const el = box.current!, ends = new AbortController(), on = { signal: ends.signal };
    const open = (id: string | null | undefined): boolean => {
      const m = map.current;
      if (!id || !m || el.querySelector(".telling")) return false;
      const fold = isFold(id), node = nodes.find((n) => n.id === id);
      const members = fold ? m.members(id) : [];
      const inside = fold ? nodes.filter((n) => members.includes(n.id)) : node && canDrill(node) && "children" in node ? node.children! : [];
      if (!inside.length) return false;
      const ids = new Set(inside.map((n) => n.id));
      const between = (fold ? edges : (node && "edges" in node && node.edges) || []).filter((e) => ids.has(e.from) && ids.has(e.to));
      const w = el.clientWidth, h = el.clientHeight, size = Math.min(380, w - 24, h - 90), at = m.screen(id), top0 = innerWidth > 820 ? 80 : 12;
      const left = Math.min(Math.max(at.x - size / 2, 12), w - size - 12), top = Math.min(Math.max(at.y - size / 2, top0), Math.max(top0, h - size - 44));
      const title = fold ? `Around ${nodes.find((n) => n.id === id.slice("more:".length))!.label}` : node!.label;
      setView({ title, nodes: inside, edges: between, left, top, size, origin: { x: at.x - left, y: at.y - top } });
      return true;
    };
    const close = () => setView(null);

    let held = false;
    addEventListener("keydown", (e) => {
      if (e.key !== " " || (e.target as Element).closest?.("input, textarea")) return;
      if (held) { e.preventDefault(); return; }
      // Space still presses a button that was reached with the keyboard.
      const active = document.activeElement;
      if (active && !el.contains(active) && active.matches("button:focus-visible, summary:focus-visible")) return;
      if (open(map.current?.hover)) { held = true; e.preventDefault(); }
    }, { ...on, capture: true });
    addEventListener("keyup", (e) => { if (e.key === " " && held) { held = false; e.preventDefault(); close(); } }, { ...on, capture: true });
    addEventListener("blur", () => { held = false; close(); }, on);

    let timer = 0, start: { x: number; y: number } | null = null, opened = false;
    const drop = () => { clearTimeout(timer); start = null; };
    el.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse") return;
      opened = false;
      if (start) { drop(); return; }
      const id = (e.target as Element).closest<HTMLElement | SVGElement>("[data-node]")?.dataset.node;
      if (!id) return;
      start = { x: e.clientX, y: e.clientY };
      timer = window.setTimeout(() => { opened = open(id); }, HOLD);
    }, on);
    el.addEventListener("pointermove", (e) => { if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) { drop(); close(); } }, on);
    for (const end of ["pointerup", "pointercancel"] as const) addEventListener(end, (e) => { if (e.pointerType !== "mouse") { drop(); close(); } }, on);
    // Letting go of a peek is not a tap.
    el.addEventListener("click", (e) => { if (opened) { opened = false; e.stopPropagation(); } }, { ...on, capture: true });
    el.addEventListener("contextmenu", (e) => { if (start || opened) e.preventDefault(); }, on);
    return () => { clearTimeout(timer); ends.abort(); };
  }, [box, map, nodes, edges]);
  return view;
}
