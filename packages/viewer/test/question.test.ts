import { expect, it } from "vitest";
import type { FlowNode } from "@flowlens/schema";
import { questionFor } from "../src/inspector/question";
import example from "../../../examples/voice-notes.flow.json";

const find = (id: string, nodes = example.children as FlowNode[]): FlowNode => {
  for (const n of nodes) { if (n.id === id) return n; const hit = "children" in n && n.children ? find(id, n.children) : undefined; if (hit) return hit; }
  return undefined as never;
};

it("points Claude at the real files of a part and everything inside it", () => {
  const q = questionFor(find("voice-pipeline"));
  expect(q).toContain('the "Voice pipeline" part of this project');
  expect(q).toMatch(/Start with \S+\.\w+/);
});
it("asks about a person without naming files", () => {
  expect(questionFor(find("user"))).not.toContain("Start with");
});
