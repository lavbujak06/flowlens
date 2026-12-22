import type { FlowNode, FlowEdge } from "@flowlens/schema";
import { TAU, distance, onCircle, xy, type Point } from "./geometry";

/** Up to this many parts all have room on the map. Above it, the small ones fold into numbered dots. */
export const FOLD_ABOVE = 14;

/** A numbered dot that stands for the small parts around one main part. */
export interface Fold extends Point { id: string; main: string; parts: string[] }

/** How a line curves: `pull` towards the middle of the map, `turn` to its own side. */
export interface Bend { pull: number; turn: number }

export interface MapLayout {
  /** The busiest part. It sits in the middle. */
  hub: string;
  /** Where each part belongs when nothing is folded. */
  places: Record<string, Point>;
  folds: Fold[];
  bends: Record<string, Bend>;
  /** Radius of a normal part. */
  size: number;
  /** Radius of the outer ring, of the dotted circles, and of the shaded discs from large to small. */
  ring: number;
  orbits: number[];
  discs: number[];
}

/** Radius of a part on a level where all of them have room. */
const RING_PART = 38;

export const isFold = (id: string) => id.startsWith("more:");

interface Graph { nodes: FlowNode[]; edges: FlowEdge[]; degree: Record<string, number>; near: Record<string, Set<string>>; ranked: FlowNode[] }

function graphOf(nodes: FlowNode[], edges: FlowEdge[]): Graph {
  const degree: Record<string, number> = {}, near: Record<string, Set<string>> = {};
  nodes.forEach((n) => { degree[n.id] = 0; near[n.id] = new Set(); });
  edges.forEach((e) => {
    if (e.from === e.to) return;
    degree[e.from]!++; degree[e.to]!++;
    near[e.from]!.add(e.to); near[e.to]!.add(e.from);
  });
  return { nodes, edges, degree, near, ranked: [...nodes].sort((a, b) => degree[b.id]! - degree[a.id]!) };
}

/** The agent never supplies positions, so every level is laid out here. The same map always gets the same layout. */
export function layoutMap(nodes: FlowNode[], edges: FlowEdge[]): MapLayout {
  const g = graphOf(nodes, edges);
  return nodes.length > FOLD_ABOVE ? layoutLarge(g) : layoutRings(g);
}

/** Tries each of the busiest parts in the middle and keeps the clearest picture. */
function layoutRings(g: Graph): MapLayout {
  const most = g.degree[g.ranked[0]!.id]!, busiest = g.ranked.filter((n) => g.degree[n.id]! >= Math.max(1, most - 1)).slice(0, 4);
  return (busiest.length ? busiest : g.ranked.slice(0, 1)).map((n) => ringsAround(g, n.id)).sort((a, b) => a.cost - b.cost)[0]!.layout;
}

/** Rings by distance: parts that talk to the middle directly are on the first ring, and so on. */
function ringsAround(g: Graph, hub: string): { layout: MapLayout; cost: number } {
  const kids: Record<string, string[]> = { [hub]: [] }, level: Record<string, number> = { [hub]: 0 }, queue = [hub];
  for (const id of queue)
    [...g.near[id]!].sort((a, b) => g.degree[b]! - g.degree[a]!).forEach((next) => {
      if (level[next] !== undefined) return;
      level[next] = level[id]! + 1; kids[id]!.push(next); kids[next] = []; queue.push(next);
    });
  // A part that nothing connects to still gets a seat on the first ring.
  g.nodes.forEach((n) => { if (level[n.id] === undefined) { level[n.id] = 1; kids[hub]!.push(n.id); kids[n.id] = []; } });

  // Each branch gets a slice of the circle as wide as it needs.
  const leaves = (id: string): number => (kids[id]!.length ? kids[id]!.reduce((s, k) => s + leaves(k), 0) : 1);
  const weight = (id: string) => leaves(id) ** 0.8, angle: Record<string, number> = {};
  const spread = (id: string, from: number, to: number) => {
    angle[id] = (from + to) / 2;
    const all = kids[id]!.reduce((s, k) => s + weight(k), 0);
    let at = from;
    kids[id]!.forEach((k) => { const end = at + ((to - from) * weight(k)) / all; spread(k, at, end); at = end; });
  };
  spread(hub, 0, 360);
  // Turn the whole map so that whoever starts the flow is on the left.
  const first = g.nodes.find((n) => n.kind === "actor" && n.id !== hub) ?? g.nodes.find((n) => n.id !== hub);
  const turn = first ? 270 - angle[first.id]! : 0;

  const depth = Math.max(...Object.values(level)), pad = 92, radius = [0];
  for (let i = 1; i <= depth; i++) {
    const seats = g.nodes.filter((n) => level[n.id] === i).length;
    // A ring with only one or two parts can sit close to the one inside it.
    const step = depth < 3 ? 176 : seats < 3 && i > 1 ? 112 : 146;
    radius[i] = Math.max(radius[i - 1]! + step, (seats * 150) / TAU);
  }
  const orbits = radius.slice(1);
  const seats = g.nodes.filter((n) => n.id !== hub).map((n) => ({ id: n.id, r: radius[level[n.id]!]!, deg: angle[n.id]! + turn }));
  const tangled = untangle(seats, hub, g.edges, first?.id);
  const layout = {
    hub, folds: [], bends: usualBends(g.edges, hub), size: RING_PART, orbits, ring: radius[depth]! + pad,
    discs: [...orbits.map((r) => r + pad).reverse(), pad],
    places: { [hub]: { x: 0, y: 0 }, ...Object.fromEntries(seats.map((s) => [s.id, onCircle(s.r, s.deg)])) },
  };
  // Fewer rings leave more room for every part. A tie goes to the busier part.
  return { layout, cost: tangled + depth * 6 - g.degree[hub]! };
}

interface Seat { id: string; r: number; deg: number }

/**
 * Slides parts along their rings until no line runs through a part it has nothing to do with, which would
 * look like a connection that is not there. Then it avoids crossing lines. Changes the seats in place
 * and returns how tangled the result still is.
 */
function untangle(seats: Seat[], hub: string, edges: FlowEdge[], fixed: string | undefined): number {
  const lines = edges.filter((e) => e.from !== e.to), bends = usualBends(edges, hub), tidy = seats.map((s) => s.deg);
  const cost = () => {
    const at: Record<string, Point> = { [hub]: { x: 0, y: 0 } };
    seats.forEach((s) => { at[s.id] = onCircle(s.r, s.deg); });
    const all = Object.entries(at);
    let c = 0;
    seats.forEach((s, i) => { c += Math.abs(s.deg - tidy[i]!) * 0.02; });
    // Names need room too, so parts keep well apart.
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) c += Math.max(0, 140 - distance(all[i]![1], all[j]![1])) * 0.5;
    const drawn = lines.map((e) => drawLine(at[e.from]!, at[e.to]!, { startGap: RING_PART, endGap: RING_PART, ...bends[e.id]! }).points.filter((_, i) => i % 3 === 0));
    lines.forEach((e, i) => all.forEach(([id, p]) => {
      if (id === e.from || id === e.to) return;
      const gap = Math.min(...drawn[i]!.map((q) => distance(p, q)));
      if (gap < RING_PART + 16) c += 40 + (RING_PART + 16 - gap) * 0.2;
    }));
    for (let i = 0; i < drawn.length; i++) for (let j = i + 1; j < drawn.length; j++) if (cross(drawn[i]!, drawn[j]!)) c += 3;
    return c;
  };
  let best = cost();
  const keepIfBetter = (undo: () => void) => { const c = cost(); if (c < best - 1e-6) { best = c; return true; } undo(); return false; };
  for (let round = 0, better = true; better && round < 8; round++) {
    better = false;
    seats.forEach((s, i) => {
      if (s.id === fixed) return;
      for (const by of [-150, -100, -60, -35, -20, -10, 10, 20, 35, 60, 100, 150, 180]) { const was = s.deg; s.deg += by; if (keepIfBetter(() => { s.deg = was; })) better = true; }
      seats.slice(i + 1).forEach((o) => {
        if (o.id === fixed) return;
        const a = s.deg, b = o.deg;
        s.deg = b; o.deg = a;
        if (keepIfBetter(() => { s.deg = a; o.deg = b; })) better = true;
      });
    });
  }
  return best;
}

function cross(a: Point[], b: Point[]): boolean {
  const side = (p: Point, q: Point, r: Point) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  for (let i = 1; i < a.length; i++) for (let j = 1; j < b.length; j++) {
    const [p, q, r, s] = [a[i - 1]!, a[i]!, b[j - 1]!, b[j]!];
    if (side(p, q, r) * side(p, q, s) < 0 && side(r, s, p) * side(r, s, q) < 0) return true;
  }
  return false;
}

/** A big level: main parts around the middle, and the small ones fanned out behind the main part they work with. */
function layoutLarge(g: Graph): MapLayout {
  const { degree, near } = g, hub = g.ranked[0]!.id, others = g.ranked.filter((n) => n.id !== hub);
  const mains = others.filter((n) => (n.kind === "actor" && n.icon === "user") || degree[n.id]! >= 4);
  for (const n of others) if (mains.length < 7 && !mains.includes(n) && degree[n.id]! >= 3) mains.push(n);
  // A level where nothing stands out still needs a few parts to gather the rest around.
  for (const n of others) if (mains.length < 4 && !mains.includes(n)) mains.push(n);

  // Every other part goes with the closest main part.
  const home: Record<string, string> = Object.fromEntries(mains.map((n) => [n.id, n.id]));
  let left = others.filter((n) => !home[n.id]);
  while (left.length) {
    const found = left.flatMap((n) => {
      const via = [...near[n.id]!].filter((q) => q !== hub && home[q]).map((q) => home[q]!).sort((a, b) => degree[a]! - degree[b]!)[0];
      return via ? [[n.id, via] as const] : [];
    });
    if (!found.length) break;
    found.forEach(([id, main]) => { home[id] = main; });
    left = left.filter((n) => !home[n.id]);
  }
  let groups = mains.map((m) => ({ main: m.id, parts: others.filter((n) => n.id !== m.id && home[n.id] === m.id).map((n) => n.id) }));
  // Parts that only know the middle get their own seat while there is room, and then join the emptiest side.
  left.splice(0, Math.max(0, 10 - groups.length)).forEach((n) => groups.push({ main: n.id, parts: [] }));
  left.forEach((n) => { [...groups].sort((a, b) => a.parts.length - b.parts.length)[0]!.parts.push(n.id); });

  groups = seatNeighboursTogether(groups, g.edges);
  const byId = new Map(g.nodes.map((n) => [n.id, n]));
  const first = Math.max(0, groups.findIndex((x) => byId.get(x.main)!.icon === "user"));
  groups = [...groups.slice(first), ...groups.slice(0, first)];

  const width = groups.map((x) => 1.5 + x.parts.length * 0.42), sum = width.reduce((a, b) => a + b, 0);
  const places: Record<string, Point> = { [hub]: { x: 0, y: 0 } }, angle: Record<string, number> = {}, folds: Fold[] = [];
  let at = 270 - (width[0]! / sum) * 180;
  groups.forEach((x, i) => {
    const span = (360 * width[i]!) / sum, middle = at + span / 2, off = x.parts.length === 1 ? 9 : 0;
    at += span;
    angle[x.main] = middle - off;
    places[x.main] = onCircle(258, middle - off);
    if (!x.parts.length) return;
    // Small parts sit on the side of whatever else they talk to, in two staggered rows.
    const lean = (id: string) => [...near[id]!].reduce((s, q) => (angle[q] === undefined ? s : s + (((angle[q]! - middle + 540) % 360) - 180)), 0);
    const parts = [...x.parts].sort((a, b) => lean(a) - lean(b)), step = span / parts.length;
    parts.forEach((id, j) => {
      angle[id] = middle - span / 2 + step * (j + 0.5) + off;
      places[id] = onCircle(parts.length < 2 || j % 2 ? 376 : 448, angle[id]!);
    });
    if (parts.length > 1) folds.push({ id: `more:${x.main}`, main: x.main, parts, ...onCircle(366, middle) });
  });
  return { hub, places, folds, bends: clearBends(g.edges, hub, places), size: 24, ring: 500, orbits: [258, 376, 448], discs: [500, 317, 118] };
}

/** Bends each line just enough to miss the parts it has nothing to do with. */
function clearBends(edges: FlowEdge[], hub: string, places: Record<string, Point>): Record<string, Bend> {
  const all = Object.entries(places), usual = usualBends(edges, hub);
  return Object.fromEntries(edges.map((e) => {
    const { turn } = usual[e.id]!, pulls = e.from === hub || e.to === hub ? [0] : [0.2, 0.1, 0.35, 0.5, 0.7, -0.15, -0.3];
    const ways = [...pulls.map((pull) => ({ pull, turn })), ...[1, -1, 1.6, -1.6].map((by) => ({ pull: 0, turn: turn + by }))];
    const hits = (bend: Bend) => {
      const { points } = drawLine(places[e.from]!, places[e.to]!, { startGap: 30, endGap: 30, ...bend });
      return all.filter(([id, p]) => id !== e.from && id !== e.to && points.some((q) => distance(p, q) < 38)).length;
    };
    return [e.id, ways.map((bend) => ({ bend, hits: hits(bend) })).sort((a, b) => a.hits - b.hits)[0]!.bend];
  }));
}

/** Orders the groups around the circle so that those that talk to each other sit side by side. */
function seatNeighboursTogether<T extends { main: string; parts: string[] }>(groups: T[], edges: FlowEdge[]): T[] {
  const groupOf: Record<string, number> = {}, talk = groups.map(() => groups.map(() => 0)), n = groups.length;
  groups.forEach((x, i) => [x.main, ...x.parts].forEach((id) => { groupOf[id] = i; }));
  edges.forEach((e) => {
    const a = groupOf[e.from], b = groupOf[e.to];
    if (a !== undefined && b !== undefined && a !== b) { talk[a]![b]!++; talk[b]![a]!++; }
  });
  const cost = (order: number[]) => {
    let c = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) c += talk[order[i]!]![order[j]!]! * Math.min(j - i, n - j + i) ** 1.5;
    return c;
  };
  let order = groups.map((_, i) => i), best = cost(order);
  for (let better = true; better;) {
    better = false;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const next = [...order];
      [next[i], next[j]] = [next[j]!, next[i]!];
      const c = cost(next);
      if (c < best - 1e-9) { order = next; best = c; better = true; }
    }
  }
  return order.map((i) => groups[i]!);
}

export interface Line { path: string; points: Point[] }

/** The nth line between the same two parts turns further away, so that they never cover each other. */
function usualBends(edges: FlowEdge[], hub: string): Record<string, Bend> {
  const seen: Record<string, number> = {};
  return Object.fromEntries(edges.map((e) => {
    const pair = [e.from, e.to].sort().join(" "), turn = (seen[pair] = (seen[pair] ?? -1) + 1);
    // Lines from the middle itself stay straight.
    return [e.id, { turn, pull: e.from === hub || e.to === hub ? 0 : 0.34 }];
  }));
}

/** The curve from `a` to `b`, stopping short of both parts. */
export function drawLine(a: Point, b: Point, o: Bend & { startGap: number; endGap: number }): Line {
  if (a.x === b.x && a.y === b.y) return drawLoop(a, o.startGap);
  // Close neighbours get a nearly straight line: there is no room for a bend.
  const pull = o.pull * Math.min(1, Math.max(0, (distance(a, b) - 60) / 180)), bend = o.turn ? 0.2 * o.turn : o.pull ? 0 : 0.08;
  const c = {
    x: ((a.x + b.x) / 2) * (1 - pull) - (b.y - a.y) * bend,
    y: ((a.y + b.y) / 2) * (1 - pull) + (b.x - a.x) * bend,
  };
  const cut = (p: Point, gap: number) => { const l = distance(p, c) || 1; return { x: p.x + ((c.x - p.x) / l) * gap, y: p.y + ((c.y - p.y) / l) * gap }; };
  const s = cut(a, o.startGap), t = cut(b, o.endGap);
  const points = Array.from({ length: 25 }, (_, i) => {
    const q = i / 24, u = 1 - q;
    return { x: u * u * s.x + 2 * q * u * c.x + q * q * t.x, y: u * u * s.y + 2 * q * u * c.y + q * q * t.y };
  });
  return { path: `M${xy(s)}Q${xy(c)} ${xy(t)}`, points };
}

/** A part that hands something back to itself. */
function drawLoop(p: Point, gap: number): Line {
  const s = { x: p.x + gap * 0.5, y: p.y - gap * 0.87 }, t = { x: p.x + gap * 0.98, y: p.y + gap * 0.17 };
  const c1 = { x: p.x + gap * 1.1, y: p.y - gap * 2.1 }, c2 = { x: p.x + gap * 2.4, y: p.y - gap * 0.4 };
  const points = Array.from({ length: 25 }, (_, i) => {
    const q = i / 24, u = 1 - q, k = [u ** 3, 3 * u * u * q, 3 * u * q * q, q ** 3] as const;
    return { x: k[0] * s.x + k[1] * c1.x + k[2] * c2.x + k[3] * t.x, y: k[0] * s.y + k[1] * c1.y + k[2] * c2.y + k[3] * t.y };
  });
  return { path: `M${xy(s)}C${xy(c1)} ${xy(c2)} ${xy(t)}`, points };
}
