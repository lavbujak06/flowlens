import type { FlowEdge } from "@flowlens/schema";
import type { Point } from "./geometry";

export interface LabelItem {
  el: HTMLElement;
  /** The part (or fold) this names, or the line it describes. Exactly one is set. */
  id?: string;
  edge?: FlowEdge;
  priority: number;
  /** Shown on its own only from this zoom on. */
  minZoom: number;
  width?: number;
  height?: number;
}

/** What is being pointed at: these stay bright and everything else falls back. */
export interface Focus { nodes: Set<string>; edges: Set<string> }

export interface LabelScene {
  zoom: number;
  width: number;
  /** Room the floating panels take on each side. */
  left: number;
  right: number;
  hover: string | null;
  selected: string | null;
  focus: Focus | null;
  marked: Set<string>;
  /** Where the thing is on screen, and the radius of the symbol there. */
  at: (item: LabelItem) => Point & { r: number };
  hidden: (item: LabelItem) => boolean;
  /** Points along the drawn lines, which labels try to keep clear of. */
  lines: Point[];
}

type Box = [x: number, y: number, w: number, h: number];
const overlaps = (a: Box, b: Box) => a[0] < b[0] + b[2] && a[0] + a[2] > b[0] && a[1] < b[1] + b[3] && a[1] + a[3] > b[1];

/**
 * Works like a street map: part names come first, busy parts before quiet ones, and a name that would
 * touch another is left out until you zoom in. Line labels appear once you are close, or while you point at a part.
 */
export function placeLabels(items: LabelItem[], s: LabelScene) {
  const taken: { box: Box; owner: LabelItem }[] = [];
  const near = (e: FlowEdge) => s.hover !== null && (e.from === s.hover || e.to === s.hover);
  const ranked = items.map((item) => {
    const at = s.at(item), gone = s.hidden(item), held = !!item.id && (item.id === s.hover || item.id === s.selected);
    const inFocus = s.focus && (item.id ? s.focus.nodes.has(item.id) : s.focus.edges.has(item.edge!.id));
    if (item.id && !gone) { const r = at.r * 0.8; taken.push({ box: [at.x - r, at.y - r, r * 2, r * 2], owner: item }); }
    const boost = (inFocus ? (item.id ? 900 : 700) : 0) + (held ? 1000 : item.edge && near(item.edge) ? 500 : item.id && s.marked.has(item.id) ? 800 : 0);
    return { item, at, gone, shut: gone || (!!s.focus && !inFocus && !held), rank: item.priority + boost };
  }).sort((a, b) => b.rank - a.rank);

  const crossings = (b: Box) => {
    let n = b[0] < s.left - 20 || b[0] + b[2] > s.width - s.right + 20 ? 50 : 0;
    for (const p of s.lines) if (p.x > b[0] && p.x < b[0] + b[2] && p.y > b[1] && p.y < b[1] + b[3]) n++;
    return n;
  };

  for (const { item, at, gone, shut, rank } of ranked) {
    item.width ??= item.el.offsetWidth;
    item.height ??= item.el.offsetHeight;
    const { x, y, r } = at, w = item.width, h = item.height, gap = item.id ? r + 5 : 7;
    const spots: [number, number][] = item.id
      ? [[x - w / 2, y + gap], [x - w / 2, y - gap - h], [x + r + 7, y - h / 2], [x - r - 7 - w, y - h / 2]]
      : [[x - w / 2, y - gap - h], [x - w / 2, y + gap], [x + gap + 5, y - h / 2], [x - gap - 5 - w, y - h / 2],
         [x + gap, y + gap], [x - gap - w, y - gap - h], [x + gap, y - gap - h], [x - gap - w, y + gap]];
    // When one part has a crowd of lines, their labels wait until there is room.
    const wanted = !shut && (!!item.id || s.zoom >= item.minZoom || (rank >= 500 && (!s.focus || s.focus.edges.size < 7 || s.zoom > 1.5)));
    let spot: [number, number] | null = null;
    if (wanted) {
      let fewest = Infinity, best: Box | null = null;
      for (const c of spots) {
        const box: Box = [c[0] - 3, c[1] - 1, w + 6, h + 2];
        if (taken.some((t) => t.owner !== item && overlaps(box, t.box))) continue;
        const n = crossings(box);
        if (n < fewest) { fewest = n; spot = c; best = box; }
        if (!n) break;
      }
      if (best) taken.push({ box: best, owner: item });
      // What you point at always gets its name.
      if (!spot && rank >= 1000) spot = spots[0]!;
    }
    const [px, py] = spot ?? spots[0]!;
    item.el.classList.toggle("on", !!spot);
    // A name without room is invisible but can still be reached with the Tab key.
    item.el.classList.toggle("quiet", !!item.id && !gone && !spot);
    // Left of its part, a name keeps its small i on the outside too, off the part itself.
    item.el.classList.toggle("before", !!item.id && px + w < x - r);
    item.el.classList.toggle("hov", !!item.id && item.id === s.hover);
    item.el.style.transform = `translate(${px.toFixed(1)}px,${py.toFixed(1)}px)`;
  }
}
