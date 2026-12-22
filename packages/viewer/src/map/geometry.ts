/** Geometry for the round map. Angles are in degrees, clockwise from the top. */
export interface Point { x: number; y: number }

export const TAU = Math.PI * 2;
const rad = (deg: number) => ((deg - 90) * Math.PI) / 180;

export const onCircle = (r: number, deg: number): Point => ({ x: Math.cos(rad(deg)) * r, y: Math.sin(rad(deg)) * r });
export const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);
export const xy = (p: Point) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`;

export const arc = (r: number, from: number, to: number) =>
  `M${xy(onCircle(r, from))}A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${xy(onCircle(r, to))}`;

/** Short marks around a circle, like on a dial. Every `every`th one is longer. */
export const dialMarks = (r: number, count: number, length: number, every: number, long: number) =>
  Array.from({ length: count }, (_, i) => {
    const deg = (i * 360) / count;
    return `M${xy(onCircle(r, deg))}L${xy(onCircle(r - (i % every ? length : long), deg))}`;
  }).join("");

/** A circle drawn as `count` pieces: one piece for each part inside. */
export function segments(r: number, count: number): string[] {
  if (count < 2) return [];
  const gap = Math.min(9, 80 / count);
  return Array.from({ length: count }, (_, i) => arc(r, (i * 360) / count + gap / 2, ((i + 1) * 360) / count - gap / 2));
}

/** An arrow head at the end of the line from `a` to `b`. */
export function arrowHead(a: Point, b: Point, length: number, halfWidth: number): string {
  const l = distance(a, b) || 1, ux = (b.x - a.x) / l, uy = (b.y - a.y) / l;
  const back = { x: b.x - ux * length, y: b.y - uy * length };
  return `M${xy(b)}L${xy({ x: back.x - uy * halfWidth, y: back.y + ux * halfWidth })}L${xy({ x: back.x + uy * halfWidth, y: back.y - ux * halfWidth })}Z`;
}

export const lengthOf = (points: Point[]) => points.reduce((sum, p, i) => sum + (i ? distance(points[i - 1]!, p) : 0), 0);
