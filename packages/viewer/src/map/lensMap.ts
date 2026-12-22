import type { FlowEdge, FlowNode } from "@flowlens/schema";
import { arrowHead, onCircle, type Point } from "./geometry";
import { FOLD_ABOVE, drawLine, isFold, type Fold, type MapLayout } from "./layout";
import { placeLabels, type Focus, type LabelItem } from "./labels";
import { canDrill } from "../scope";

/** Folded parts come out above the first zoom and go back below the second, so the edge never flickers. */
const OPEN_AT = 1.5, SHUT_AT = 1.38;
/** Below this width the panels sit at the bottom instead of the side. Matches index.css. */
const NARROW = 820;

export const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const easeOut = (t: number) => 1 - (1 - t) ** 4;

/** Calls `step` with 0..1 over `ms`. Returns a function that stops it. */
function animate(ms: number, step: (t: number) => void, done?: () => void): () => void {
  if (reducedMotion() || ms <= 0) { step(1); done?.(); return () => {}; }
  let raf = 0;
  const start = performance.now();
  const frame = (now: number) => {
    const t = Math.min(1, Math.max(0, (now - start) / ms));
    step(t);
    if (t < 1) raf = requestAnimationFrame(frame); else done?.();
  };
  raf = requestAnimationFrame(frame);
  return () => cancelAnimationFrame(raf);
}

/** Middle of the view in map units, and how many pixels one unit takes. */
export interface Camera { x: number; y: number; k: number }

/** How this level comes on screen. */
export type Arrival = { how: "in" } | { how: "out"; from: string; camera?: Camera } | null;

export interface MapState {
  selected: string | null;
  /** Parts that must be visible even when their group is folded. */
  marked: string[];
  panelOpen: boolean;
  /** A story is playing. It has the map to itself, so pointing does nothing. */
  telling: boolean;
}

export interface LensMap {
  readonly hover: string | null;
  readonly zoomLevel: number;
  camera(): Camera;
  update(state: MapState): void;
  zoom(how: "in" | "out" | "fit"): void;
  /** Fly into a part, or back out, before the level changes. */
  into(id: string): Promise<void>;
  outward(): Promise<void>;
  /** Zoom towards a numbered dot until it opens. */
  unfold(foldId: string): void;
  /** The parts still waiting inside a numbered dot. */
  members(foldId: string): string[];
  /** Shows a story up to one of its stops. With `ms`, the dot walks there first. False when something else came in between. */
  tell(stops: string[], index: number, ms: number): Promise<boolean>;
  screen(id: string): Point;
  destroy(): void;
}

export interface MapInput { nodes: FlowNode[]; edges: FlowEdge[]; layout: MapLayout; state: MapState; arrival: Arrival }
export interface MapEvents {
  onHover: (id: string | null) => void;
  /** Scrolling in past a part, or out past the edge of the level. */
  onScrollInto: (id: string) => void;
  onScrollOut: () => void;
}

/**
 * Moves everything on the map: camera, folding, focus and labels. React draws the elements once per level
 * (see MapCanvas) and this places them, because they move on every frame while you zoom.
 */
export function createLensMap(root: HTMLElement, { nodes, edges, layout, state: firstState, arrival }: MapInput, events: MapEvents): LensMap {
  const svg = root.querySelector<SVGSVGElement>("svg.world")!;
  const all = <T extends Element>(selector: string) => [...root.querySelectorAll<T>(selector)];
  const byKey = <T extends Element>(selector: string, key: (el: T) => string) => new Map(all<T>(selector).map((el) => [key(el), el]));
  const partEls = byKey<SVGGElement>("svg.world [data-node]", (el) => el.dataset.node!);
  const edgeEls = new Map(all<SVGGElement>("svg.world [data-edge]").map((g) => [g.dataset.edge!, {
    g, wire: g.querySelector(".wire")!, tip: g.querySelector(".tip")!, runs: [...g.querySelectorAll("animateMotion")],
  }]));

  const { hub, places, folds, size: partSize } = layout, big = nodes.length > FOLD_ABOVE;
  const rim = Math.max(24, layout.ring * 0.07), reach = layout.ring + rim + 16;
  const foldOf = new Map<string, Fold>(folds.flatMap((f) => f.parts.map((id) => [id, f] as const)));
  const foldById = new Map(folds.map((f) => [f.id, f]));

  let state = firstState, hover: string | null = null, focus: Focus | null = null, dead = false, leaving = false;
  const cam: Camera = { x: 0, y: 0, k: 1 };
  /** Pixels per unit when the whole map fits. Zoom levels are counted from here. */
  let fitK = 1;

  // ---- parts and folding ----
  const position: Record<string, Point> = {};
  nodes.forEach((n) => { const f = foldOf.get(n.id), p = f ?? places[n.id]!; position[n.id] = { x: p.x, y: p.y }; });
  const forced = new Set<string>();
  let allOpen = !big, partScale = 1, shown: FlowEdge[] = [], stopFolding = () => {};
  const openness: Record<string, number> = Object.fromEntries([...foldOf.keys()].map((id) => [id, 0]));

  const folded = (id: string) => foldOf.has(id) && !allOpen && !forced.has(id);
  /** Where a line to this part ends: at the part, or at the dot it is folded into. */
  const seat = (id: string) => (folded(id) ? foldOf.get(id)!.id : id);
  const place = (id: string): Point => foldById.get(id) ?? position[id]!;
  const rank = (id: string) => (id === hub ? (big ? 1.6 : 1) : big && !foldOf.has(id) ? 1.24 : 1);
  const radius = (id: string) => (isFold(id) ? 17 : partSize * rank(id)) * partScale;

  const middles: Record<string, Point> = {};
  const line = (e: FlowEdge) => {
    const l = drawLine(position[e.from]!, position[e.to]!, {
      startGap: radius(seat(e.from)) + 6 * partScale, endGap: radius(seat(e.to)) + 6 * partScale, ...layout.bends[e.id]!,
    });
    middles[e.id] = l.points[12]!;
    return { ...l, tip: arrowHead(l.points[21]!, l.points[24]!, (big ? 7 : 8) * partScale, (big ? 3.4 : 4) * partScale) };
  };

  const ringPoints = [0.1, 0.5, 0.9].flatMap((q) => Array.from({ length: 160 }, (_, i) => onCircle(layout.ring + rim * q, i * 2.25)));
  let avoid: Point[] = ringPoints;
  const paint = () => {
    nodes.forEach((n) => {
      const p = position[n.id]!;
      partEls.get(n.id)!.setAttribute("transform", `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) scale(${(rank(n.id) * partScale).toFixed(3)})`);
    });
    folds.forEach((f) => partEls.get(f.id)!.setAttribute("transform", `translate(${f.x.toFixed(1)} ${f.y.toFixed(1)}) scale(${partScale.toFixed(3)})`));
    avoid = [...ringPoints];
    const visible = new Set(shown);
    edges.forEach((e) => {
      const l = line(e), el = edgeEls.get(e.id)!;
      el.wire.setAttribute("d", l.path); el.tip.setAttribute("d", l.tip);
      el.runs.forEach((r) => r.setAttribute("path", l.path));
      if (visible.has(e)) avoid.push(...l.points);
    });
    svg.style.setProperty("--s", partScale.toFixed(3));
    restWalker();
  };

  /** Decides what is folded, then lets parts travel between their dot and their own place. */
  const applyFolds = (instantly = false) => {
    const seen = new Set<string>();
    // Lines that would lie on top of each other at a dot are drawn once.
    shown = edges.filter((e) => {
      const a = seat(e.from), b = seat(e.to), key = `${a}>${b}`;
      const touchesFold = isFold(a) || isFold(b);
      if (touchesFold && (a === b || seen.has(key))) return false;
      seen.add(key);
      return true;
    });
    const visible = new Set(shown);
    edges.forEach((e) => edgeEls.get(e.id)!.g.classList.toggle("gone", !visible.has(e)));
    folds.forEach((f) => {
      const left = f.parts.filter(folded).length, el = partEls.get(f.id)!;
      el.classList.toggle("gone", !left);
      el.querySelector("text")!.textContent = `+${left}`;
    });
    foldOf.forEach((_, id) => partEls.get(id)!.classList.toggle("gone", folded(id)));
    stopFolding();
    const from = { ...openness }, moving = [...foldOf.keys()].filter((id) => openness[id] !== (folded(id) ? 0 : 1));
    if (!moving.length) { paint(); return; }
    const step = (u: number) => {
      moving.forEach((id) => {
        const target = folded(id) ? 0 : 1, t = (openness[id] = from[id]! + (target - from[id]!) * u), a = foldOf.get(id)!, b = places[id]!;
        position[id] = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      });
      paint();
    };
    if (instantly) step(1); else stopFolding = animate(420, (t) => { step(easeOut(t)); draw(); });
  };
  const force = (ids: string[]) => {
    const next = ids.filter((id) => foldOf.has(id));
    if (next.length === forced.size && next.every((id) => forced.has(id))) return;
    forced.clear(); next.forEach((id) => forced.add(id));
    applyFolds();
  };

  // ---- a story: the parts it has been at, and a dot that walks between them ----
  const walker = svg.querySelector<SVGGElement>(".walker")!;
  let told: Focus | null = null, stopWalk = () => {}, teller: string | null = null;
  const putWalker = (p: Point) => walker.setAttribute("transform", `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) scale(${partScale.toFixed(3)})`);
  const restWalker = () => { if (teller) { const p = position[teller]!; putWalker({ x: p.x, y: p.y - radius(teller) - 7 * partScale }); } };

  // ---- focus: one part and everything it talks to ----
  const refocus = () => {
    if (state.telling) {
      focus = told ?? { nodes: new Set(), edges: new Set() };
      showFocus();
      return;
    }
    const at = hover ?? state.selected;
    // The part you are inside can be selected too. It is not on this map.
    const id = at && (foldById.has(at) || position[at]) ? (isFold(at) ? at : seat(at)) : null;
    focus = null;
    if (id) {
      focus = { nodes: new Set([id]), edges: new Set() };
      for (const e of shown) {
        const a = seat(e.from), b = seat(e.to);
        if (a === id || b === id) { focus.nodes.add(a).add(b); focus.edges.add(e.id); }
      }
      if (isFold(id)) focus.nodes.add(foldById.get(id)!.main);
    }
    showFocus();
  };
  const showFocus = () => {
    svg.classList.toggle("tuned", !!focus);
    partEls.forEach((el, key) => { el.classList.toggle("in", !!focus?.nodes.has(key)); el.classList.toggle("hov", key === hover); });
    edgeEls.forEach((el, key) => el.g.classList.toggle("in", !!focus?.edges.has(key)));
  };

  // ---- labels ----
  const weight: Record<string, number> = Object.fromEntries(nodes.map((n) => [n.id, canDrill(n) ? 2 : 0]));
  edges.forEach((e) => { weight[e.from]!++; weight[e.to]!++; });
  const edgeById = new Map(edges.map((e) => [e.id, e]));
  const labels: LabelItem[] = [
    ...all<HTMLElement>(".label.name").map((el): LabelItem => ({ el, id: el.dataset.node!, minZoom: 0, priority: isFold(el.dataset.node!) ? 90 : 100 + weight[el.dataset.node!]! })),
    ...all<HTMLElement>(".label.line").map((el): LabelItem => {
      const edge = edgeById.get(el.dataset.edgeLabel!)!;
      return { el, edge, minZoom: big ? 2.3 : 1.45, priority: 10 - (edge.order ?? 5) / 10 };
    }),
  ];

  // ---- camera ----
  /** Space the panels take, so the map centres itself in what is left. */
  const insets = () => {
    const narrow = innerWidth < NARROW, open = state.panelOpen;
    return { left: 24, right: open && !narrow ? 392 : 24, top: narrow ? 112 : 16, bottom: narrow ? (state.telling ? 230 : open ? root.clientHeight * 0.48 : 150) : 16 };
  };
  const centred = (p: Point, k: number): Camera => {
    const n = insets();
    return { k, x: p.x + (n.right - n.left) / 2 / k, y: p.y + (n.bottom - n.top) / 2 / k };
  };
  const whole = (): Camera => {
    const n = insets(), w = Math.max(80, root.clientWidth - n.left - n.right), h = Math.max(80, root.clientHeight - n.top - n.bottom);
    return centred({ x: 0, y: 0 }, Math.min(w / (reach * 2), h / (reach * 2), 1.5));
  };
  const toScreen = (p: Point): Point => ({ x: (p.x - cam.x) * cam.k + root.clientWidth / 2, y: (p.y - cam.y) * cam.k + root.clientHeight / 2 });

  const draw = () => {
    if (dead) return;
    const w = root.clientWidth, h = root.clientHeight, { k } = cam, zoom = k / fitK;
    // Parts grow slower than the map does, which is what makes room for names.
    const wanted = Math.min(1.3, zoom ** -0.62) * (big ? 1.12 * Math.max(1, 0.56 / fitK) ** 0.75 : 1);
    const open = !big || (allOpen ? zoom > SHUT_AT : zoom > OPEN_AT), rescaled = Math.abs(wanted - partScale) > 0.002;
    if (rescaled) partScale = wanted;
    if (open !== allOpen) { allOpen = open; applyFolds(); refocus(); }
    else if (rescaled) paint();
    svg.setAttribute("viewBox", `${cam.x - w / 2 / k} ${cam.y - h / 2 / k} ${w / k} ${h / k}`);
    const n = insets();
    placeLabels(labels, {
      zoom, width: w, left: n.left, right: n.right, hover, selected: state.selected, focus, marked: new Set(state.marked), lines: avoid.map(toScreen),
      at: ({ id, edge }) => ({ ...toScreen(id ? place(id) : middles[edge!.id]!), r: id ? (radius(id) + 3) * k : 0 }),
      hidden: ({ id, edge }) => (edge ? !shown.includes(edge) || folded(edge.from) || folded(edge.to) : isFold(id!) ? !foldById.get(id!)!.parts.some(folded) : folded(id!)),
    });
  };

  let stopFlight = () => {};
  const fly = (to: Camera, ms: number) => {
    stopFlight();
    const from = { ...cam };
    return new Promise<void>((resolve) => {
      const stop = animate(ms, (t) => {
        const e = easeInOut(t);
        cam.k = from.k * (to.k / from.k) ** e;
        // Move so that the target grows out of its own place on screen.
        const s = Math.abs(to.k - from.k) < 1e-6 ? e : (1 / from.k - 1 / cam.k) / (1 / from.k - 1 / to.k);
        cam.x = from.x + (to.x - from.x) * s; cam.y = from.y + (to.y - from.y) * s;
        draw();
      }, resolve);
      stopFlight = () => { stop(); resolve(); };
    });
  };
  const zoomBy = (factor: number, px: number, py: number, ms: number) => {
    const w = root.clientWidth, h = root.clientHeight, k = Math.min(Math.max(cam.k * factor, fitK * 0.7), fitK * 9);
    const x = cam.x + (px - w / 2) / cam.k, y = cam.y + (py - h / 2) / cam.k;
    void fly({ k, x: x - (px - w / 2) / k, y: y - (py - h / 2) / k }, ms);
  };

  // ---- pointer ----
  const point = (id: string | null) => { if (state.telling) id = null; if (hover === id || dead) return; hover = id; refocus(); draw(); events.onHover(id); };
  let hoverTimer = 0, dragged = false, pinch = 0, drag: { x: number; y: number; cam: Camera } | null = null;
  const pointers = new Map<number, Point>();
  const nodeUnder = (e: Event) => (e.target as Element).closest<HTMLElement | SVGElement>("[data-node]")?.dataset.node ?? null;
  const local = (x: number, y: number) => { const r = root.getBoundingClientRect(); return { x: x - r.x, y: y - r.y }; };

  const listeners = new AbortController(), on = { signal: listeners.signal };
  root.addEventListener("pointerdown", (e) => {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    drag = { x: e.clientX, y: e.clientY, cam: { ...cam } };
    dragged = false;
  }, on);
  root.addEventListener("pointermove", (e) => {
    if (e.pointerType === "mouse" && !drag) {
      // Leaving waits a little longer than arriving, so crossing a gap does not flash the whole map.
      const id = nodeUnder(e);
      clearTimeout(hoverTimer);
      if (id !== hover) hoverTimer = window.setTimeout(() => point(id), id ? 80 : 220);
    }
    if (!drag) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size > 1) {
      const [a, b] = [...pointers.values()] as [Point, Point], d = Math.hypot(a.x - b.x, a.y - b.y), mid = local((a.x + b.x) / 2, (a.y + b.y) / 2);
      if (pinch) zoomBy(d / pinch, mid.x, mid.y, 0);
      pinch = d; dragged = true;
      return;
    }
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!dragged && Math.hypot(dx, dy) <= 5) return;
    dragged = true;
    stopFlight();
    cam.x = drag.cam.x - dx / cam.k; cam.y = drag.cam.y - dy / cam.k;
    draw();
  }, on);
  const release = (e: PointerEvent) => {
    pointers.delete(e.pointerId); pinch = 0;
    // Lifting one of two fingers carries on as a drag from where the other one is.
    const rest = [...pointers.values()][0];
    drag = rest ? { ...rest, cam: { ...cam } } : null;
  };
  root.addEventListener("pointerup", release, on);
  root.addEventListener("pointercancel", release, on);
  root.addEventListener("pointerleave", (e) => {
    if (e.pointerType !== "mouse") return;
    drag = null; pointers.clear(); clearTimeout(hoverTimer); point(null);
  }, on);
  // Letting go after a drag is not a click.
  root.addEventListener("click", (e) => { if (dragged) { e.stopPropagation(); dragged = false; } }, { ...on, capture: true });
  // Tabbing to a name does what pointing at it does.
  root.addEventListener("focusin", (e) => { if ((e.target as Element).matches(":focus-visible")) point(nodeUnder(e)); }, on);
  root.addEventListener("focusout", (e) => { if (!root.contains(e.relatedTarget as Node | null)) point(null); }, on);

  // The arrow keys go to the closest part on that side.
  root.addEventListener("keydown", (e) => {
    const way = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
    const from = way && nodeUnder(e);
    if (!way || !from || state.telling) return;
    e.preventDefault();
    const a = place(from), names = labels.filter((l) => l.id && l.id !== from && (isFold(l.id) ? foldById.get(l.id)!.parts.some(folded) : !folded(l.id)));
    let best: LabelItem | null = null, least = Infinity;
    for (const l of names) {
      const b = place(l.id!), along = (b.x - a.x) * way[0]! + (b.y - a.y) * way[1]!, aside = Math.abs((b.x - a.x) * way[1]!) + Math.abs((b.y - a.y) * way[0]!);
      if (along > 1 && along + aside * 2 < least) { least = along + aside * 2; best = l; }
    }
    best?.el.querySelector<HTMLElement>(".label-text")!.focus();
  }, on);

  /** Right after a level change the same scroll is often still going. */
  let calmUntil = performance.now() + (arrival ? 700 : 0);
  const nearest = (p: Point) => {
    let best: string | null = null, least = Math.max(420, root.clientHeight * 0.6);
    nodes.forEach((n) => { if (folded(n.id)) return; const q = toScreen(position[n.id]!), d = Math.hypot(q.x - p.x, q.y - p.y); if (d < least) { least = d; best = n.id; } });
    return best;
  };
  root.addEventListener("wheel", (e) => {
    e.preventDefault();
    if (leaving || state.telling || performance.now() < calmUntil) return;
    const p = local(e.clientX, e.clientY), zoom = cam.k / fitK, closer = e.deltaY < 0;
    if (closer && zoom > 3) {
      const id = hover ?? nearest(p), node = nodes.find((n) => n.id === id);
      if (node && canDrill(node)) { events.onScrollInto(node.id); return; }
    }
    if (!closer && zoom < 0.8) { calmUntil = performance.now() + 250; events.onScrollOut(); }
    zoomBy(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.004), p.x, p.y, 0);
  }, { ...on, passive: false });

  const resizer = new ResizeObserver(() => {
    if (!root.clientWidth) return;
    const zoom = cam.k / fitK, fit = whole();
    fitK = fit.k;
    if (Math.abs(zoom - 1) < 0.02) Object.assign(cam, fit); else cam.k = fitK * zoom;
    draw();
  });

  // ---- first picture ----
  if (reducedMotion()) { svg.setCurrentTime?.(3); svg.pauseAnimations?.(); }
  const fit = whole();
  fitK = fit.k;
  Object.assign(cam, fit);
  force([...(state.selected ? [state.selected] : []), ...state.marked]);
  applyFolds(true);
  refocus();
  if (arrival?.how === "in") { cam.k = fit.k * 0.72; draw(); void fly(fit, 520); }
  else if (arrival?.how === "out" && position[arrival.from]) {
    Object.assign(cam, position[arrival.from], { k: fit.k * 3 });
    draw();
    void fly(arrival.camera ?? fit, 520);
  } else draw();
  resizer.observe(root);
  // Names are measured once, so measure again when the real font arrives.
  void document.fonts?.ready.then(() => { labels.forEach((l) => { l.width = l.height = undefined; }); draw(); });

  return {
    get hover() { return hover; },
    get zoomLevel() { return cam.k / fitK; },
    camera: () => ({ ...cam }),
    update(next) {
      const wasOpen = state.panelOpen, wasTelling = state.telling;
      state = next;
      svg.classList.toggle("telling", next.telling);
      if (next.telling !== wasTelling) {
        stopWalk(); told = teller = null; hover = null;
        if (!next.telling) partEls.forEach((el) => el.classList.remove("now"));
        void fly(whole(), 420);
      }
      force([...(next.selected ? [next.selected] : []), ...next.marked]);
      refocus();
      draw();
      if (next.panelOpen !== wasOpen) {
        const zoom = cam.k / fitK, fit = whole();
        fitK = fit.k;
        // Someone who has zoomed in keeps their view. Everyone else gets the whole map in the space that is left.
        if (Math.abs(zoom - 1) < 0.15) void fly(fit, 320); else draw();
      }
    },
    zoom(how) {
      if (how === "fit") void fly(whole(), 420);
      else zoomBy(how === "in" ? 1.6 : 1 / 1.6, root.clientWidth / 2, root.clientHeight / 2, 260);
    },
    into(id) {
      leaving = true; root.classList.add("leaving");
      return fly({ ...place(seat(id)), k: cam.k * 3.4 }, 460);
    },
    outward() {
      leaving = true; root.classList.add("leaving");
      return fly({ ...cam, k: cam.k * 0.55 }, 300);
    },
    unfold(foldId) {
      const f = foldById.get(foldId), main = f && places[f.main];
      if (f && main) void fly(centred({ x: (f.x * 2 + main.x) / 3, y: (f.y * 2 + main.y) / 3 }, fitK * 2.1), 760);
    },
    members: (foldId) => foldById.get(foldId)?.parts.filter(folded) ?? [],
    tell(stops, index, ms) {
      stopWalk();
      const past = stops.slice(0, index + 1), me = past[index]!;
      // Each stop hangs on the latest part before it that it has an arrow with.
      const lineTo = (i: number) => {
        for (let j = i - 1; j >= 0; j--) { const hit = edges.find((e) => e.from === past[j] && e.to === past[i]) ?? edges.find((e) => e.to === past[j] && e.from === past[i]); if (hit) return hit; }
        return undefined;
      };
      told = { nodes: new Set(past), edges: new Set(past.flatMap((_, i) => lineTo(i)?.id ?? [])) };
      partEls.forEach((el, id) => el.classList.toggle("now", id === me));
      refocus(); draw();
      const edge = index && ms && !reducedMotion() ? lineTo(index) : undefined;
      if (!edge) { teller = me; restWalker(); return Promise.resolve(true); }
      teller = null;
      const back = edge.to !== me;
      return new Promise((resolve) => {
        const stop = animate(ms, (t) => {
          const { points } = line(edge), at = easeInOut(t) * (points.length - 1), i = Math.min(points.length - 2, Math.floor(at));
          const pick = (j: number) => points[back ? points.length - 1 - j : j]!, a = pick(i), b = pick(i + 1);
          putWalker({ x: a.x + (b.x - a.x) * (at - i), y: a.y + (b.y - a.y) * (at - i) });
        }, () => { teller = me; restWalker(); stopWalk = () => {}; resolve(true); });
        stopWalk = () => { stop(); stopWalk = () => {}; resolve(false); };
      });
    },
    screen: (id) => toScreen(place(isFold(id) ? id : seat(id))),
    destroy() {
      dead = true;
      stopWalk(); stopFlight(); stopFolding(); clearTimeout(hoverTimer);
      listeners.abort(); resizer.disconnect(); root.classList.remove("leaving");
    },
  };
}
