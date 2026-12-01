import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { validateFlow, looksLikeCode } from "../src/index.js";

const load = () =>
  JSON.parse(readFileSync(fileURLToPath(new URL("../../../examples/voice-notes.flow.json", import.meta.url)), "utf8"));

/** Reach a node by id anywhere in the tree. */
function find(scope: any, id: string): any {
  for (const c of scope.children ?? []) {
    if (c.id === id) return c;
    const hit = find(c, id);
    if (hit) return hit;
  }
}

function errorsFor(mutate: (d: any) => void) {
  const d = load();
  mutate(d);
  return validateFlow(d).issues.filter((i) => i.level === "error");
}

describe("valid example", () => {
  it("passes with no errors", () => {
    const r = validateFlow(load());
    expect(r.issues.filter((i) => i.level === "error")).toEqual([]);
    expect(r.ok).toBe(true);
  });
  it("has no warnings: leaf nodes are normal", () => {
    expect(validateFlow(load()).issues).toEqual([]);
  });
});

describe("schema errors", () => {
  it("rejects an unknown icon", () => {
    expect(errorsFor((d) => { d.children[0].icon = "rocket"; }).length).toBeGreaterThan(0);
  });
  it("rejects children on a module", () => {
    expect(errorsFor((d) => { find(d, "audio-route").children = [find(d, "user"), find(d, "auth")]; }).length).toBeGreaterThan(0);
  });
  it("rejects a module without files", () => {
    expect(errorsFor((d) => { delete find(d, "db-client").files; }).length).toBeGreaterThan(0);
  });
  it("rejects a scope with only one child", () => {
    expect(errorsFor((d) => { find(d, "voice-pipeline").children = [find(d, "show-note")]; }).length).toBeGreaterThan(0);
  });
  it("rejects more than 9 children", () => {
    expect(errorsFor((d) => {
      d.children = Array.from({ length: 10 }, (_, i) => ({ ...structuredClone(d.children[0]), id: `n-${i}` }));
    }).length).toBeGreaterThan(0);
  });
  it("rejects an unknown field", () => {
    expect(errorsFor((d) => { d.children[0].x = 1; }).length).toBeGreaterThan(0);
  });
  it("rejects a low-confidence vulnerability", () => {
    expect(errorsFor((d) => { d.vulnerabilities[0].confidence = "low"; }).length).toBeGreaterThan(0);
  });
  it("rejects a quiz question with 2 options", () => {
    expect(errorsFor((d) => { d.quiz[0].options = d.quiz[0].options.slice(0, 2); }).length).toBeGreaterThan(0);
  });
});

describe("cross-checks", () => {
  it("rejects duplicate ids", () => {
    const e = errorsFor((d) => { find(d, "show-note").id = "size-check"; });
    expect(e.some((i) => i.message.includes("duplicate id"))).toBe(true);
  });
  it("rejects an edge that crosses scopes", () => {
    const e = errorsFor((d) => { d.edges[0].to = "db-client"; });
    expect(e.some((i) => i.message.includes("same level"))).toBe(true);
  });
  it("rejects an answerId that is not an option", () => {
    const e = errorsFor((d) => { d.quiz[0].answerId = "z"; });
    expect(e.some((i) => i.path.endsWith("answerId"))).toBe(true);
  });
  it("rejects focusNodeIds outside the level", () => {
    const e = errorsFor((d) => { d.quiz[0].focusNodeIds = ["db-client"]; });
    expect(e.some((i) => i.path.includes("focusNodeIds"))).toBe(true);
  });
  it("rejects a vulnerability pointing at a missing node", () => {
    const e = errorsFor((d) => { d.vulnerabilities[0].nodeId = "ghost"; });
    expect(e.some((i) => i.path.endsWith("nodeId"))).toBe(true);
  });
  it("requires edges and 2 quiz questions on a node with children", () => {
    const e = errorsFor((d) => { const n = find(d, "voice-pipeline"); n.edges = []; n.quiz = [n.quiz[0]]; });
    expect(e.length).toBeGreaterThanOrEqual(2);
  });
  it("rejects a tree deeper than 6 levels", () => {
    const e = errorsFor((d) => {
      const mk = (depth: number): any => ({
        ...structuredClone(find(d, "show-note")),
        id: `deep-${depth}`, label: `Deep ${depth}`, kind: "step",
        ...(depth < 7 ? {
          children: [mk(depth + 1), { ...structuredClone(find(d, "show-note")), id: `leaf-${depth}` }],
          edges: [{ id: `de-${depth}`, from: `deep-${depth + 1}`, to: `leaf-${depth}`, label: "data" }],
          quiz: [0, 1].map((k) => ({
            id: `dq-${depth}-${k}`, prompt: "Q?", answerId: "a", explanation: "Because.",
            options: ["a", "b", "c"].map((o) => ({ id: o, text: o })), focusNodeIds: [`leaf-${depth}`],
          })),
        } : {}),
      });
      find(d, "show-note").children = [mk(1), { ...structuredClone(find(d, "show-note")), id: "leaf-top" }];
      find(d, "show-note").edges = [{ id: "de-top", from: "deep-1", to: "leaf-top", label: "data" }];
      find(d, "show-note").quiz = [0, 1].map((k) => ({
        id: `dq-top-${k}`, prompt: "Q?", answerId: "a", explanation: "Because.",
        options: ["a", "b", "c"].map((o) => ({ id: o, text: o })), focusNodeIds: ["leaf-top"],
      }));
    });
    expect(e.some((i) => i.message.includes("deeper than"))).toBe(true);
  });
});

describe("no raw code", () => {
  it.each([
    ["code fence", "Use ```ts\nconst a = 1\n``` here"],
    ["arrow function", "It runs (x) => x + 1 on the list"],
    ["function definition", "It calls function(req, res) to answer"],
    ["code statement", "import fs from 'fs'"],
    ["object literal", "Sends { userId: 1 } to the server"],
  ])("flags %s in an inspector field", (_name, bad) => {
    const e = errorsFor((d) => { d.children[0].inspector.summary = bad; });
    expect(e.some((i) => i.message.includes("source code"))).toBe(true);
  });
  it("allows plain sentences with quotes and file names", () => {
    expect(looksLikeCode("audioRoute.ts hands the 'transcript' to dbClient.ts")).toBeNull();
  });
});

describe("notMapped", () => {
  it("accepts a list of unmapped parts", () => {
    const d = load();
    d.notMapped = [{ name: "docs/", reason: "Written guides, no logic" }];
    expect(validateFlow(d).ok).toBe(true);
  });
  it("rejects an entry with no reason", () => {
    expect(errorsFor((d) => { d.notMapped = [{ name: "docs/" }]; }).length).toBeGreaterThan(0);
  });
  it("rejects code in a reason", () => {
    expect(errorsFor((d) => { d.notMapped = [{ name: "tools", reason: "const x = 1;" }]; }).length).toBeGreaterThan(0);
  });
});

describe("quiz answer positions", () => {
  it("warns when most answers share one option position", () => {
    const d = load();
    const flat: any[] = [];
    const walk = (s: any) => { (s.quiz ?? []).forEach((q: any) => flat.push(q)); (s.children ?? []).forEach(walk); };
    walk(d);
    flat.forEach((q) => { const first = q.options[0].id; q.answerId = first; });
    const r = validateFlow(d);
    expect(r.ok).toBe(true);
    expect(r.issues.some((i) => i.level === "warning" && i.message.includes("quiz answers are option 1"))).toBe(true);
  });
  it("is quiet on the example", () => {
    expect(validateFlow(load()).issues.filter((i) => i.message.includes("quiz answers"))).toEqual([]);
  });
});
