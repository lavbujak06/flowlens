import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { validateFlow, looksLikeCode, mightBeCode, wordFinder } from "../src/index.js";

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
  it("allows 30 parts at the top and 9 inside a part", () => {
    const parts = (d: any, n: number) => Array.from({ length: n }, (_, i) => ({ ...structuredClone(find(d, "user")), id: `n-${i}` }));
    const tooMany = (change: (d: any) => void) => errorsFor(change).some((e) => /at most/.test(e.message));
    expect(tooMany((d) => { d.children = parts(d, 30); })).toBe(false);
    expect(tooMany((d) => { d.children = parts(d, 31); })).toBe(true);
    expect(tooMany((d) => { find(d, "voice-pipeline").children = parts(d, 9); })).toBe(false);
    expect(tooMany((d) => { find(d, "voice-pipeline").children = parts(d, 10); })).toBe(true);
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
    ["if statement", "if (req.user.id !== note.ownerId) return res.status(403)"],
    ["SQL query", "SELECT * FROM users WHERE id = $1"],
    ["variable declaration", "let user = await load()"],
    ["Python function", "def save(note):"],
  ])("flags %s in an inspector field", (_name, bad) => {
    const e = errorsFor((d) => { d.children[0].inspector.summary = bad; });
    expect(e.some((i) => i.message.includes("source code"))).toBe(true);
  });
  it("allows plain sentences with quotes and file names", () => {
    expect(mightBeCode("audioRoute.ts hands the 'transcript' to dbClient.ts")).toBeNull();
  });
});

describe("ordinary wording is not code", () => {
  it.each([
    "import contacts", "export CSV file", "let user in", "const value", "export default settings", "import photos from the phone",
    "select notes from the list", "Asks if (and only if) the user is signed in", "Checks if (e.g. on mobile) sound is allowed",
    "delete from trash", "the function (when on) sends mail", "calls /users/{id}", "update settings", "class list",
  ])("accepts %s as an edge label with no warning", (label) => {
    const d = load();
    d.edges[0].label = label;
    expect(validateFlow(d).issues).toEqual([]);
  });
  it.each(["form => server", "calls audioRoute.save(note)", "Uses req.user to decide", "signed in && owner"])("only warns about %s", (label) => {
    const d = load();
    d.edges[0].label = label;
    const r = validateFlow(d);
    expect(r.ok).toBe(true);
    expect(r.issues.map((i) => i.level)).toEqual(["warning"]);
  });
});

describe("weak maps", () => {
  it("rejects a top level with no edges, once", () => {
    const e = errorsFor((d) => { d.edges = []; });
    expect(e.map((i) => i.path)).toEqual(["$.edges"]);
  });
  it("rejects a node nothing is connected to", () => {
    const e = errorsFor((d) => { d.stories = []; const id = d.children[0].id; d.edges = d.edges.filter((x: any) => x.from !== id && x.to !== id); });
    expect(e).toHaveLength(1);
    expect(e[0]!.message).toContain("not connected");
  });
  it("does not count an edge from a node to itself as a connection", () => {
    const e = errorsFor((d) => { d.stories = []; const id = d.children[0].id; d.edges.forEach((x: any) => { if (x.from === id) x.to = id; }); });
    expect(e.some((i) => i.message.includes("not connected"))).toBe(true);
  });
  it("rejects options that say the same thing", () => {
    const e = errorsFor((d) => { d.quiz[0].options[1].text = ` ${d.quiz[0].options[0].text.toUpperCase()}. `; });
    expect(e.some((i) => i.message.includes("same thing"))).toBe(true);
  });
  it("warns about filler explanations", () => {
    const d = load();
    const walk = (s: any) => (s.children ?? []).forEach((c: any) => { for (const k in c.inspector) c.inspector[k] = "Does stuff."; walk(c); });
    walk(d);
    const messages = validateFlow(d).issues.map((i) => i.message);
    expect(messages.some((m) => m.includes("too short"))).toBe(true);
    expect(messages.some((m) => m.includes("same summary"))).toBe(true);
  });
  it("can still be drawn, unlike a map with broken structure", () => {
    const weak = load(); weak.edges = [];
    expect(validateFlow(weak)).toMatchObject({ ok: false, viewable: true });
    const broken = load(); broken.edges[0].to = "ghost";
    expect(validateFlow(broken)).toMatchObject({ ok: false, viewable: false });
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

describe("a quiz that gives itself away", () => {
  const questions = (d: any) => {
    const flat: any[] = [];
    const walk = (s: any) => { flat.push(...(s.quiz ?? [])); (s.children ?? []).forEach(walk); };
    walk(d);
    return flat;
  };
  it("warns when the right answer is usually the longest option", () => {
    const d = load();
    questions(d).forEach((q) => { q.options.find((o: any) => o.id === q.answerId).text += ", with a good deal of extra detail that the others do not have"; });
    const r = validateFlow(d);
    expect(r.ok).toBe(true);
    expect(r.issues.some((i) => i.level === "warning" && i.message.includes("longest option in 7 of 7"))).toBe(true);
  });
  it.each(["Option B is right because it checks first.", "All of the above are true.", "The first option is wrong."])("warns about %s, because options are shuffled", (text) => {
    const d = load();
    d.quiz[0].explanation = text;
    expect(validateFlow(d).issues.some((i) => i.message.includes("shuffles"))).toBe(true);
  });
  it("does not mind which position the right answer is in", () => {
    const d = load();
    questions(d).forEach((q) => { q.options.sort((a: any) => (a.id === q.answerId ? -1 : 1)); });
    expect(validateFlow(d).issues).toEqual([]);
  });
});

describe("proofs, words and stories", () => {
  const issuesFor = (change: (d: any) => void) => { const d = load(); change(d); return validateFlow(d).issues; };
  it("has nothing to say about the example", () => { expect(validateFlow(load()).issues).toEqual([]); });
  it("lists the arrows without a proof in one warning", () => {
    const w = issuesFor((d) => { delete d.edges[0].proof; delete d.edges[1].proof; });
    expect(w).toEqual([expect.objectContaining({ level: "warning", message: expect.stringContaining("2 of 15 arrows have no proof (e-user-web, e-web-auth)") })]);
  });
  it("wants a proof to be a short name on one line", () => {
    for (const text of ["x".repeat(61), "a\nb", "a"]) expect(errorsFor((d) => { d.edges[0].proof.text = text; })).toHaveLength(1);
  });
  it("warns about hard words nobody explained, also in the plural", () => {
    const w = issuesFor((d) => { d.children[0].inspector.rule = "Uses two webhooks and a Hashed token to get in."; });
    expect(w.map((i) => i.message)).toEqual([expect.stringContaining("may not know: hashed, token, webhook.")]);
  });
  it("takes the longest word, and never half of one", () => {
    const found = [..."Two session cookies, a session, obsession".matchAll(wordFinder(["session", "session cookie"])!)].map((m) => m[1]);
    expect(found).toEqual(["session cookie", "session"]);
    expect(wordFinder([])).toBeNull();
    expect(wordFinder(["C++ (old)"])!.test("in C++ (old) code")).toBe(true);
  });
  it("keeps stories on the arrows", () => {
    expect(errorsFor((d) => { d.stories[0].steps[1].at = "auth"; }).map((e) => e.path)).toEqual(["$.stories[0].steps[1].at", "$.stories[0].steps[2].at"]);
    expect(errorsFor((d) => { d.stories[0].steps[1].at = "ghost"; })[0]!.message).toContain("not a top-level part");
    expect(errorsFor((d) => { d.stories[0].steps[2].at = "web-app"; })[0]!.message).toContain("already at");
  });
  it("can go back to an earlier part and on from there", () => {
    expect(errorsFor((d) => { d.stories[1].steps.push({ at: "voice-pipeline", say: "Another recording comes in." }); })).toEqual([]);
  });
});
