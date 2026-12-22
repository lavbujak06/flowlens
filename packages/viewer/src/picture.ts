import type { FlowEdge, FlowNode } from "@flowlens/schema";
import { ICON_SHAPES } from "./icons/shapes";
import { arrowHead, dialMarks, distance, segments, type Point } from "./map/geometry";
import { FOLD_ABOVE, drawLine, isFold, layoutMap } from "./map/layout";
import { wrap } from "./map/text";

type Box = [x: number, y: number, w: number, h: number];
const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]));

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
const n1 = (n: number) => n.toFixed(1);

const FONT = 15, LINE = 18;

/**
 * The top level of a map as a picture that needs no viewer, for a README. It uses the viewer's own layout, so
 * both look the same. There is no browser here to measure text, so widths are estimated.
 */
export function drawPicture(nodes: FlowNode[], edges: FlowEdge[], title: string): string {
  const layout = layoutMap(nodes, edges), { hub, places, folds, size } = layout, big = nodes.length > FOLD_ABOVE;
  // Nothing unfolds here, so a big map does not need the room for it.
  const ring = big ? layout.ring - 45 : layout.ring, discs = layout.discs.map((r) => Math.min(r, ring));
  const rim = Math.max(24, ring * 0.07), half = ring + rim + 28;
  const foldOf = new Map(folds.flatMap((f) => f.parts.map((id) => [id, f] as const)));
  const seat = (id: string) => foldOf.get(id)?.id ?? id;
  const at = (id: string): Point => folds.find((f) => f.id === id) ?? places[id]!;
  const scale = (id: string) => (id === hub ? (big ? 1.6 : 1) : big ? 1.24 : 1), radius = (id: string) => (isFold(id) ? 17 : size * scale(id));

  const drawn = new Set<string>(), points: Point[] = [];
  const lines = edges.flatMap((e) => {
    const from = seat(e.from), to = seat(e.to), key = `${from}>${to}`;
    // Lines that would lie on top of each other at a numbered dot are drawn once.
    if ((isFold(from) || isFold(to)) && (from === to || drawn.has(key))) return [];
    drawn.add(key);
    const l = drawLine(at(from), at(to), { startGap: radius(from) + 6, endGap: radius(to) + 6, ...layout.bends[e.id]! });
    points.push(...l.points);
    const long = l.points.reduce((sum, p, i) => sum + (i ? distance(l.points[i - 1]!, p) : 0), 0), seconds = Math.max(1.5, long / 44);
    return [`<path class="wire" d="${l.path}"${e.style === "async" ? ' stroke-dasharray="4 5"' : ""}/><path class="tip" d="${arrowHead(l.points[21]!, l.points[24]!, 8, 4)}"/>`
      + `<circle class="run" r="${big ? 3 : 4}"><animateMotion dur="${n1(seconds)}s" repeatCount="indefinite" path="${l.path}"/></circle>`];
  });

  const shown = nodes.filter((n) => !foldOf.has(n.id)), icon = Math.round(size * 0.74);
  const parts = shown.map((n) => {
    const p = places[n.id]!, inside = n.kind !== "module" && n.kind !== "actor" ? n.children?.length ?? 0 : 0;
    return `<g class="${n.id === hub ? "part hub" : "part"}" transform="translate(${n1(p.x)} ${n1(p.y)}) scale(${scale(n.id)})"><circle class="face" r="${size}"/>`
      + segments(size, inside).map((d) => `<path class="rim" d="${d}"/>`).join("")
      + `<g class="icon" transform="translate(${-icon / 2} ${-icon / 2}) scale(${(icon / 24).toFixed(3)})">${ICON_SHAPES[n.icon]}</g></g>`;
  });
  const dots = folds.map((f) => `<g transform="translate(${n1(f.x)} ${n1(f.y)})"><circle class="fold" r="17"/><text y="5" text-anchor="middle">+${f.parts.length}</text></g>`);

  // Each name takes the side where it covers the least. Names already placed count most.
  const symbols = [...shown.map((n) => n.id), ...folds.map((f) => f.id)].map((id) => { const p = at(id), r = radius(id) + 2; return { id, box: [p.x - r, p.y - r, r * 2, r * 2] as Box }; });
  const names: Box[] = [];
  const labels = [...shown].sort((a, b) => Number(b.id === hub) - Number(a.id === hub)).map((n) => {
    const p = places[n.id]!, r = radius(n.id), rows = wrap(n.label, 18), w = Math.max(...rows.map((t) => t.length)) * FONT * 0.56, h = rows.length * LINE;
    const spots: Box[] = [[p.x - w / 2, p.y + r + 6, w, h], [p.x - w / 2, p.y - r - 6 - h, w, h], [p.x + r + 8, p.y - h / 2, w, h], [p.x - r - 8 - w, p.y - h / 2, w, h],
      ...[[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([sx, sy]): Box => [p.x + sx! * r * 0.85 - (sx! < 0 ? w : 0), p.y + sy! * r * 0.85 - (sy! < 0 ? h : 0), w, h])];
    const cost = (b: Box) => names.reduce((s, o) => s + overlap(b, o) * 10, 0) + symbols.reduce((s, o) => s + (o.id === n.id ? 0 : overlap(b, o.box) * 4), 0)
      + points.filter((q) => q.x > b[0] - 2 && q.x < b[0] + w + 2 && q.y > b[1] && q.y < b[1] + h).length * 30
      + (Math.abs(b[0]) > half - 8 || Math.abs(b[0] + w) > half - 8 ? 1e5 : 0);
    const best = spots.map((b) => ({ b, c: cost(b) })).sort((x, y) => x.c - y.c)[0]!.b;
    names.push(best);
    const x = n1(best[0] + w / 2);
    return `<text class="name" text-anchor="middle">${rows.map((t, i) => `<tspan x="${x}" y="${n1(best[1] + LINE * (i + 0.76))}">${escape(t)}</tspan>`).join("")}</text>`;
  });

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${[-half, -half, half * 2, half * 2].map(n1).join(" ")}" width="${Math.round(half * 2)}" role="img" aria-label="${escape(title)}">
<title>${escape(title)}</title>
<style>
text { font: 500 ${FONT}px "IBM Plex Sans", system-ui, -apple-system, "Segoe UI", sans-serif; fill: #1b2226; }
.name { stroke: #f4f5f5; stroke-width: 4px; stroke-linejoin: round; paint-order: stroke; }
.wire { fill: none; stroke: #78848b; stroke-width: 1.6; } .tip { fill: #78848b; } .run { fill: #0b6f6a; }
.face { fill: #fff; stroke: #1b222617; } .rim { fill: none; stroke: #1b2226; stroke-width: 2.6; } .fold { fill: #dfe2e4; stroke: #1b222633; }
.icon { fill: none; stroke: #1b2226; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
.hub .face { fill: #1b2226; } .hub .icon { stroke: #fff; } .hub .rim { stroke: #fff; transform: scale(.9); }
@media (prefers-reduced-motion: reduce) { .run { display: none; } }
</style>
<rect x="${n1(-half)}" y="${n1(-half)}" width="100%" height="100%" rx="24" fill="#d3d8db"/>
${discs.map((r, i) => `<circle r="${n1(r)}" fill="${["#fdfdfc", "#f3f4f4", "#e9ebec", "#dfe2e4"][Math.min(3, discs.length - 1 - i)]}"/>`).join("")}
${layout.orbits.filter((r) => r < ring - 30).map((r) => `<circle r="${n1(r)}" fill="none" stroke="#1b2226" stroke-opacity=".1" stroke-dasharray="2 5"/>`).join("")}
<circle r="${n1(ring + rim / 2)}" fill="none" stroke="#dde1e3" stroke-width="${n1(rim)}"/><circle r="${n1(ring)}" fill="none" stroke="#1b2226" stroke-opacity=".16"/><circle r="${n1(ring + rim)}" fill="none" stroke="#1b2226" stroke-opacity=".16"/>
<path d="${dialMarks(ring + rim, 180, rim * 0.22, 5, rim * 0.36)}" fill="none" stroke="#1b2226" stroke-opacity=".42"/>
${lines.join("\n")}
${dots.join("\n")}
${parts.join("\n")}
${labels.join("\n")}
</svg>
`;
}
