import { describe, expect, it } from "vitest";
import type { FlowEdge, FlowNode } from "@flowlens/schema";
import { drawLine, layoutMap } from "../src/map/layout";
import { distance } from "../src/map/geometry";
import example from "../../../examples/voice-notes.flow.json";

const part = (id: string): FlowNode => ({ id, label: id, kind: "module", icon: "service", files: ["a.ts"], inspector: { summary: "s", dataIn: "i", rule: "r", dataOut: "o", onFailure: "f" } });
const map = (links: string[], extra: string[] = []) => {
  const edges: FlowEdge[] = links.map((l, i) => { const [from, to] = l.split(">") as [string, string]; return { id: `e${i}`, from, to, label: "data" }; });
  const nodes = [...new Set([...edges.flatMap((e) => [e.from, e.to]), ...extra])].map(part);
  return { nodes, edges };
};
/** Parts that a line runs through although it does not connect to them. */
const runsThrough = ({ nodes, edges }: { nodes: FlowNode[]; edges: FlowEdge[] }) => {
  const l = layoutMap(nodes, edges);
  return edges.flatMap((e) => {
    const { points } = drawLine(l.places[e.from]!, l.places[e.to]!, { startGap: l.size, endGap: l.size, ...l.bends[e.id]! });
    return nodes.filter((n) => n.id !== e.from && n.id !== e.to && points.some((p) => distance(p, l.places[n.id]!) < l.size)).map((n) => `${e.from}>${e.to} runs through ${n.id}`);
  });
};
const closest = (places: Record<string, { x: number; y: number }>) => {
  const all = Object.values(places);
  return Math.min(...all.flatMap((a, i) => all.slice(i + 1).map((b) => distance(a, b))));
};
/** A made-up big project: `n` parts around a gateway, some of them busy. */
const large = (n: number) => map(Array.from({ length: n }, (_, i) => (i < 6 ? `gate>p${i}` : `p${i % 6}>p${i}`)).concat(["p0>p1", "p2>p3", "p4>p5"]));

describe("layoutMap", () => {
  it("puts the busiest part in the middle", () => {
    const { nodes, edges } = map(["a>hub", "hub>b", "hub>c", "c>d"]);
    const l = layoutMap(nodes, edges);
    expect(l.hub).toBe("hub");
    expect(l.places.hub).toEqual({ x: 0, y: 0 });
  });
  it("never draws a line through a part it has nothing to do with", () => {
    expect(runsThrough({ nodes: example.children as FlowNode[], edges: example.edges as FlowEdge[] })).toEqual([]);
    // Everything talks to both the screen and the database, two steps apart.
    const fan = ["screen>a", "screen>b", "screen>c", "screen>d", "screen>e", "a>db", "b>db", "c>db", "d>db", "user>screen"];
    expect(runsThrough(map(fan))).toEqual([]);
    expect(runsThrough(map(["hub>a", "hub>b", "a>far", "hub>far2", "far2>far", "b>far", "hub>c"]))).toEqual([]);
  });
  it("gives every part its own place, including one that nothing connects to", () => {
    const { nodes, edges } = map(["a>b", "b>c"], ["alone"]);
    const l = layoutMap(nodes, edges);
    expect(Object.keys(l.places).sort()).toEqual(["a", "alone", "b", "c"]);
    expect(closest(l.places)).toBeGreaterThan(l.size * 2);
  });
  it("copes with no lines, a part that feeds itself, and two lines between the same parts", () => {
    expect(Object.keys(layoutMap([part("a"), part("b")], []).places)).toHaveLength(2);
    const { nodes, edges } = map(["a>a", "a>b", "b>a", "a>b"]);
    const l = layoutMap(nodes, edges);
    const paths = edges.map((e) => drawLine(l.places[e.from]!, l.places[e.to]!, { startGap: 40, endGap: 40, ...l.bends[e.id]! }).path);
    expect(paths.join()).not.toMatch(/NaN|Infinity/);
    expect(new Set(paths).size).toBe(4);
  });
  it("folds nothing while all parts have room", () => {
    const { nodes, edges } = large(13);
    expect(nodes).toHaveLength(14);
    expect(layoutMap(nodes, edges).folds).toEqual([]);
  });
  it.each([14, 20, 29])("folds the small parts of a project with %i parts around its middle", (n) => {
    const { nodes, edges } = large(n), l = layoutMap(nodes, edges);
    expect(l.folds.length).toBeGreaterThan(0);
    const inside = l.folds.flatMap((f) => f.parts);
    expect(new Set(inside).size).toBe(inside.length);
    expect(inside).not.toContain(l.hub);
    expect(nodes.length - inside.length).toBeLessThanOrEqual(12);
    expect(closest(l.places)).toBeGreaterThan(l.size * 2);
  });
  it("bends the lines of a big project around the parts in between", () => {
    const { nodes, edges } = large(29);
    // The small parts of p0 also hear from the middle, straight past p0 itself.
    expect(runsThrough({ nodes, edges: [...edges, ...map(["gate>p6", "gate>p12", "gate>p18"]).edges.map((e) => ({ ...e, id: `far-${e.id}` }))] })).toEqual([]);
  });
  it("gives the same map the same layout every time", () => {
    const { nodes, edges } = large(25);
    expect(layoutMap(nodes, edges)).toEqual(layoutMap(nodes, edges));
  });
});
