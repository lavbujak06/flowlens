import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { runAuto, runHook } from "../src/hook.js";
import { runPatch, runShow } from "../src/patch.js";
import { readChanges } from "../src/changes.js";
import { findProject, readMap } from "../src/project.js";
import { runFindings, runSave } from "../src/save.js";
import { findRunning, startServer, stopWhenIdle } from "../src/serve.js";
import { getStatus, readSaved, runStatus } from "../src/status.js";
import { runValidate } from "../src/validate.js";

const example = JSON.parse(readFileSync(fileURLToPath(new URL("../../../examples/voice-notes.flow.json", import.meta.url)), "utf8"));
let root: string;
const at = (path: string) => join(root, path);
const read = (path: string) => readFileSync(at(path), "utf8");
const json = (path: string) => JSON.parse(read(path));
function write(path: string, text: string) { mkdirSync(dirname(at(path)), { recursive: true }); writeFileSync(at(path), text); }
const git = (...args: string[]) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "core.autocrlf=false", ...args], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
const patch = (p: unknown) => { write(".flowlens/patch.json", JSON.stringify(p)); return runPatch(root, at(".flowlens/patch.json")); };
const status = () => { const s = readSaved(root); if ("problem" in s) throw new Error(s.problem); return getStatus(root, s.doc)!; };
const oldParts = () => status().parts.map((p) => p.id);
const hook = (more = {}) => { const out = runHook(JSON.stringify({ cwd: root, hook_event_name: "Stop", stop_hook_active: false, ...more })); return out ? JSON.parse(out).hookSpecificOutput.additionalContext as string : ""; };
const nodes = (doc: any): any[] => { const out: any[] = []; const walk = (ns: any[]) => ns.forEach((n) => { out.push(n); walk(n.children ?? []); }); walk(doc.children); return out; };
const edges = (scope: any): any[] => [...(scope.edges ?? []), ...(scope.children ?? []).flatMap(edges)];

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "flowlens-living-"));
  for (const f of new Set<string>([...nodes(example).flatMap((n) => n.files ?? []), ...example.vulnerabilities.flatMap((v: any) => v.files)])) write(f, `// ${f}\nexport const a = 1;\n${edges(example).filter((e) => e.proof.file === f).map((e) => `// ${e.proof.text}\n`).join("")}`);
  write("src/ui/Button.tsx", "export const Button = 1;\n");
  write(".flowlens/flow.json", JSON.stringify(example));
  git("init", "-q");
  expect(runSave(at(".flowlens/flow.json")).code).toBe(0);
  git("add", "-A"); git("commit", "-qm", "start");
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("save", () => {
  it("never lets a finding into a commit", () => {
    const committed = git("ls-files").split("\n");
    expect(committed).toContain("flowlens/map.json");
    expect(committed.some((f) => f.startsWith(".flowlens"))).toBe(false);
    const [v] = example.vulnerabilities;
    for (const f of committed.filter((f) => f.startsWith("flowlens/"))) for (const secret of [v.title, v.whatIsWrong, v.howToFix, "vulnerabilities"]) expect(read(f)).not.toContain(secret);
    expect(json(".flowlens/findings.json").findings).toHaveLength(1);
  });
  it("puts the findings back when the map is opened here, and copes without them", () => {
    expect((readMap(at("flowlens/map.json")) as any).vulnerabilities[0]).toEqual(example.vulnerabilities[0]);
    rmSync(at(".flowlens"), { recursive: true });
    expect((readMap(at("flowlens/map.json")) as any).vulnerabilities).toEqual([]);
    expect(runValidate(at("flowlens/map.json"))).toMatchObject({ code: 0, viewable: true });
  });
  it("finds the project's files from inside flowlens/", () => {
    expect(runValidate(at("flowlens/map.json")).output).not.toContain("not found");
  });
  it("saves nothing when the map has errors", () => {
    const before = read("flowlens/map.json");
    write(".flowlens/flow.json", JSON.stringify({ ...example, title: "New", edges: [] }));
    const r = runSave(at(".flowlens/flow.json"));
    expect(r.code).toBe(1);
    expect(r.output).toContain("Nothing was saved");
    expect(read("flowlens/map.json")).toBe(before);
  });
  it("warns when the map gives away an open finding", () => {
    const doc = structuredClone(example), { nodeId } = doc.vulnerabilities[0];
    nodes(doc).find((n) => n.id === nodeId).inspector.rule = "Saves the note without checking who sent it.";
    write(".flowlens/flow.json", JSON.stringify(doc));
    expect(runSave(at(".flowlens/flow.json")).output).toContain('says "without checking"');
  });
  it("warns when git already follows the private folder", () => {
    git("add", "-f", ".flowlens/findings.json");
    expect(runSave(at(".flowlens/flow.json")).output).toContain("git already follows .flowlens/findings.json");
  });
  it("treats code that changed after the map was written as not read yet", () => {
    const later = Date.now() / 1000 + 60;
    utimesSync(at("src/lib/auth.ts"), later, later);
    runSave(at(".flowlens/flow.json"));
    expect(oldParts()).toEqual(["auth"]);
  });
  it("draws a picture for GitHub, with names that cannot break it", () => {
    const doc = structuredClone(example);
    doc.children[0].label = `<img src=x> & "[y](z)"`;
    write(".flowlens/flow.json", JSON.stringify(doc));
    runSave(at(".flowlens/flow.json"));
    expect(read("flowlens/README.md")).toContain("(map.svg)");
    expect(read("flowlens/README.md")).not.toMatch(/[^\\]<img/);
    expect(read("flowlens/map.svg")).toContain("Notes database");
    expect(read("flowlens/map.svg")).not.toContain("<img");
    expect(read("flowlens/map.svg")).not.toMatch(/NaN|undefined/);
  });
});

describe("status", () => {
  it("is up to date right after a save", () => {
    expect(runStatus(root, false)).toEqual({ code: 0, output: "Up to date." });
  });
  it("lists exactly the parts whose files changed", () => {
    write("src/lib/auth.ts", "export const a = 2;\n");
    write("src/ui/Button.tsx", "export const Button = 2;\n");
    expect(oldParts()).toEqual(["auth"]);
    expect(status().newFiles).toEqual([]);
  });
  it("notices files that are gone, and new ones that no part covers", () => {
    rmSync(at("src/lib/auth.ts"));
    write("src/pay/checkout.ts", "export const pay = 1;\n");
    write("src/pay/checkout.test.ts", "test\n");
    write("notes.md", "hello\n");
    expect(status().parts).toMatchObject([{ id: "auth", gone: ["src/lib/auth.ts"], changed: [] }]);
    expect(status().newFiles).toEqual(["src/pay/checkout.ts"]);
  });
  it("does not mind Windows line endings, blank lines or trailing spaces", () => {
    write("src/lib/auth.ts", read("src/lib/auth.ts").replaceAll("\n", "  \r\n\r\n"));
    expect(oldParts()).toEqual([]);
  });
  it("says when a finding may be out of date", () => {
    write(example.vulnerabilities[0].files[0], "fixed\n");
    expect(status().findings).toEqual([example.vulnerabilities[0].id]);
  });
  it("works in a project without git", () => {
    rmSync(at(".git"), { recursive: true });
    write("node_modules/x/index.js", "x");
    write("src/new.ts", "x");
    expect(status()).toMatchObject({ parts: [], newFiles: ["src/new.ts"] });
  });
  it("never looks outside the project", () => {
    const map = json("flowlens/map.json");
    nodes(map).find((n) => n.id === "auth").files = ["../../etc/passwd"];
    write("flowlens/map.json", JSON.stringify(map));
    expect(status().parts).toMatchObject([{ id: "auth", gone: ["../../etc/passwd"] }]);
  });
  it("explains conflict marks and a missing files.json instead of crashing", () => {
    rmSync(at("flowlens/files.json"));
    expect(runStatus(root, false)).toMatchObject({ code: 1, output: expect.stringContaining("files.json is missing") });
    write("flowlens/map.json", "<<<<<<< HEAD\n{}");
    expect(runStatus(root, false)).toMatchObject({ code: 1, output: expect.stringContaining("conflict") });
  });
});

describe("patch", () => {
  it("changes one part and leaves every other line as it was", () => {
    write("src/app/record/checkSize.ts", "limit 50\n");
    const before = read("flowlens/map.json").split("\n");
    const r = patch({ update: [{ id: "size-check", inspector: { rule: "Recordings over 50 MB are refused." } }] });
    expect(r).toMatchObject({ code: 0, output: expect.stringContaining("up to date") });
    const after = read("flowlens/map.json").split("\n");
    expect(after).toHaveLength(before.length);
    expect(after.filter((l, i) => l !== before[i] && !l.includes("generatedAt"))).toEqual([expect.stringContaining("over 50 MB")]);
  });
  it("only clears the parts it was told about", () => {
    write("src/lib/auth.ts", "2\n"); write("db/schema.sql", "2\n");
    const r = patch({ checked: ["auth"] });
    expect(r.output).toContain("Still out of date");
    expect(oldParts()).toEqual(["notes-db"]);
  });
  it("adds a part with its arrow, and removes one along with its arrows", () => {
    write("src/app/record/trim.ts", "x\n");
    const like = nodes(example).find((n) => n.id === "size-check");
    expect(patch({ add: [
      { to: "voice-pipeline", node: { ...like, id: "trim", label: "Trim silence", files: ["src/app/record/trim.ts"] } },
      { to: "voice-pipeline", edge: { id: "size-check-to-trim", from: "size-check", to: "trim", label: "accepted recording" } },
    ] })).toMatchObject({ code: 0 });
    expect(status()).toMatchObject({ parts: [], newFiles: [] });
    expect(patch({ remove: ["trim"] })).toMatchObject({ code: 0, output: expect.stringContaining("also removed the arrow") });
    // Leaving it out was a decision, so its file is not announced as new.
    expect(status()).toMatchObject({ parts: [], newFiles: [] });
  });
  it("changes nothing when the result would be wrong", () => {
    const before = read("flowlens/map.json");
    for (const bad of [
      { update: [{ id: "ghost", label: "x" }] }, { checked: ["ghost"] }, { remove: ["ghost"] }, { extra: [] }, { update: {} }, { add: [{ to: "user", node: {} }] },
      { update: [{ id: "auth", label: "far too long a name for any part of a map" }] }, { add: [{ to: "top", node: { ...example.children[2], id: "alone" } }] },
    ]) expect(patch(bad), JSON.stringify(bad)).toMatchObject({ code: 1 });
    expect(read("flowlens/map.json")).toBe(before);
  });
  it("forgets a finding that was fixed, and a new file that needs no place", () => {
    write("src/ui/Card.tsx", "x\n");
    expect(patch({ remove: [example.vulnerabilities[0].id], ignore: ["src/ui/Card.tsx"] })).toMatchObject({ code: 0 });
    expect(json(".flowlens/findings.json").findings).toEqual([]);
    expect(status().newFiles).toEqual([]);
  });
  it("shows a part with what it needs, and not the rest of the map", () => {
    const { output } = runShow(root, ["size-check"]);
    expect(JSON.parse(output)).toMatchObject({ part: { id: "size-check" }, in: "voice-pipeline" });
    expect(JSON.parse(output).edges.length).toBeGreaterThan(0);
    expect(output.length).toBeLessThan(read("flowlens/map.json").length / 4);
    expect(runShow(root, ["ghost"]).code).toBe(1);
    expect(JSON.parse(runShow(root, ["top"]).output).parts).toHaveLength(5);
  });
});

describe("after each reply", () => {
  it("says nothing in a project without a map, or when the map is right", () => {
    expect(hook()).toBe("");
    const empty = mkdtempSync(join(tmpdir(), "flowlens-none-"));
    expect(findProject(empty)).toBeNull();
    expect(hook({ cwd: empty })).toBe("");
    expect(runHook("not json")).toBe("");
  });
  it("asks once per change and never in a circle", () => {
    write("src/lib/auth.ts", "2\n");
    expect(hook({ cwd: at("src/lib") })).toContain("- auth (Sign-in): src/lib/auth.ts changed");
    expect(hook()).toBe("");
    write("src/lib/auth.ts", "3\n");
    expect(hook({ stop_hook_active: true })).toBe("");
    expect(hook({ permission_mode: "plan" })).toBe("");
    expect(hook()).toContain("auth");
    patch({ checked: ["auth"] });
    expect(hook()).toBe("");
  });
  it("leaves a lot of changes at once to the user", () => {
    for (const n of nodes(example)) for (const f of n.files ?? []) write(f, "other branch\n");
    expect(hook()).toContain("do not update it now");
  });
  it("can wait for a commit, or be turned off", () => {
    expect(runAuto(root, "sometimes").code).toBe(1);
    runAuto(root, "on-commit");
    write("src/lib/auth.ts", "2\n");
    expect(hook()).toBe("");
    git("commit", "-qam", "change");
    expect(hook()).toContain("auth");
    runAuto(root, "off");
    write("src/lib/auth.ts", "3\n");
    expect(hook()).toBe("");
  });
});

it("the page gets the same answer as flowlens status", async () => {
  write("viewer/index.html", "x");
  write("src/lib/auth.ts", "2\n");
  const s = await startServer({ file: at("flowlens/map.json"), port: 0, viewerDir: at("viewer") });
  try {
    expect(await (await fetch(`${s.url}/status.json`)).json()).toEqual({ ...JSON.parse(runStatus(root, true).output), last: null });
    expect((await (await fetch(`${s.url}/flow.json`)).json()).vulnerabilities).toHaveLength(1);
  } finally { s.close(); }
  expect(existsSync(at("flowlens/map.svg"))).toBe(true);
});

describe("arrows", () => {
  const validate = () => runValidate(at("flowlens/map.json")).output;
  it("are checked against the code", () => {
    expect(validate()).not.toContain("proof");
    const map = json("flowlens/map.json");
    map.edges[0].proof = { file: "src/gone.ts", text: "whatever" };
    map.edges[1].proof.text = "madeUpName";
    map.edges[2].proof.file = "../outside.ts";
    write("flowlens/map.json", JSON.stringify(map));
    expect(validate()).toContain('gives "src/gone.ts" as its proof, which is not there');
    expect(validate()).toContain('gives "madeUpName" as its proof, but');
    expect(validate()).toContain('gives "../outside.ts" as its proof, which is not there');
  });
  it("are listed when their proof disappears, without a second round of updates", () => {
    write("src/lib/auth.ts", "rewritten\n");
    expect(status().arrows).toEqual(["e-web-auth"]);
    expect(runStatus(root, false).output).toContain("no longer in the code: e-web-auth");
    expect(patch({ checked: ["auth"] }).output).toContain('"e-web-auth"');
    expect(hook()).toBe("");
  });
});

describe("security checks", () => {
  const unchecked = () => { const { vulnerabilities: _, securityChecked: __, ...doc } = example; return doc; };
  const served = () => readMap(at("flowlens/map.json")) as any;
  it("says that nobody looked when a map comes without findings", () => {
    rmSync(at(".flowlens/findings.json"));
    write(".flowlens/flow.json", JSON.stringify(unchecked()));
    expect(runSave(at(".flowlens/flow.json")).output).toContain("Security has not been checked");
    expect(served().securityChecked).toBeUndefined();
  });
  it("keeps an earlier check when the map is made again", () => {
    write(".flowlens/flow.json", JSON.stringify(unchecked()));
    runSave(at(".flowlens/flow.json"));
    expect(served()).toMatchObject({ securityChecked: example.securityChecked, vulnerabilities: [{ id: example.vulnerabilities[0].id }] });
    expect(read("flowlens/map.json")).not.toContain("securityChecked");
  });
  it("saves a new check, also when it found nothing", () => {
    const before = read("flowlens/map.json"), save = (list: unknown) => { write(".flowlens/list.json", JSON.stringify(list)); const s = readSaved(root); if ("problem" in s) throw s.problem; return runFindings(root, s.doc, at(".flowlens/list.json")); };
    expect(save([])).toMatchObject({ code: 0, output: expect.stringContaining("0 security findings") });
    expect(served()).toMatchObject({ securityChecked: new Date().toISOString().slice(0, 10), vulnerabilities: [] });
    expect(save(example.vulnerabilities).code).toBe(0);
    expect(served().vulnerabilities).toEqual(example.vulnerabilities);
    const bad = save([{ ...example.vulnerabilities[0], nodeId: "ghost" }, { id: "x" }]);
    expect(bad).toMatchObject({ code: 1, output: expect.stringContaining('no "ghost" on the map') });
    expect(served().vulnerabilities).toHaveLength(1);
    expect(read("flowlens/map.json")).toBe(before);
  });
});

it("a map of one feature does not replace the map of the project", () => {
  const before = read("flowlens/map.json");
  write(".flowlens/quick.json", JSON.stringify({ ...example, scope: "feature" }));
  expect(runSave(at(".flowlens/quick.json"))).toMatchObject({ code: 1, output: expect.stringContaining("flowlens open .flowlens/quick.json") });
  expect(read("flowlens/map.json")).toBe(before);
  expect(runSave(at(".flowlens/quick.json"), undefined, true).code).toBe(0);
});

describe("what the last update changed", () => {
  it("remembers the old and the new text, and which questions are new", () => {
    const question = { ...example.quiz[0], id: "q-limit", prompt: "What happens to a 40 MB recording now?" };
    patch({ say: "Recordings can be up to 50 MB.", update: [{ id: "size-check", inspector: { rule: "Up to 50 MB." } }], add: [{ to: "top", question }] });
    expect(readChanges(root)).toMatchObject({
      say: "Recordings can be up to 50 MB.", questions: ["q-limit"], arrows: [],
      parts: [{ id: "size-check", what: "changed", texts: [{ field: "rule", before: expect.stringContaining("25 MB"), after: "Up to 50 MB." }] }],
    });
    expect(git("status", "--porcelain")).not.toContain("changes.json");
  });
  it("names new and removed parts and arrows", () => {
    const { children: _, ...auth } = nodes(example).find((n) => n.id === "auth");
    patch({ remove: ["story-return", "auth"], add: [{ to: "top", node: { ...auth, id: "login", label: "Login" } }, { to: "top", edge: { id: "e-login", from: "web-app", to: "login", label: "email" } }] });
    expect(readChanges(root)).toMatchObject({
      parts: [{ id: "login", what: "new" }, { id: "auth", what: "removed", label: "Sign-in" }],
      arrows: [{ what: "new", text: "email, from Web app to Login" }, { what: "removed", text: expect.stringContaining("to Sign-in") }],
    });
  });
  it("keeps the last real change when an update finds nothing to rewrite, and starts over with a new map", () => {
    patch({ update: [{ id: "size-check", inspector: { rule: "Up to 50 MB." } }] });
    patch({ checked: ["auth"] });
    expect(readChanges(root)!.parts).toHaveLength(1);
    runSave(at(".flowlens/flow.json"));
    expect(readChanges(root)).toBeNull();
  });
});

describe("stories and words in a patch", () => {
  it("can be added, rewritten and removed", () => {
    const steps = example.stories[0].steps;
    expect(patch({ update: [{ id: "story-record", name: "A new name" }], add: [{ story: { id: "s-new", name: "Third", steps } }, { word: { word: "Webm", means: "A kind of sound file." } }, { word: { word: "SESSION", means: "Newer." } }] }).code).toBe(0);
    const map = json("flowlens/map.json");
    expect(map.stories.map((s: any) => s.name)).toEqual(["A new name", "Someone comes back later", "Third"]);
    expect(map.words.filter((w: any) => /^session$/i.test(w.word))).toEqual([{ word: "SESSION", means: "Newer." }]);
    patch({ remove: ["s-new"] });
    expect(json("flowlens/map.json").stories).toHaveLength(2);
  });
  it("says so when a removed arrow breaks a story", () => {
    const r = patch({ remove: ["e-web-auth", "auth"] });
    expect(r).toMatchObject({ code: 1, output: expect.stringContaining("$.stories[1].steps[2].at") });
  });
});

describe("a map that is already open", () => {
  it("is found again, and only a request from flowlens can stop it", async () => {
    write("viewer/index.html", "x");
    const file = at("flowlens/map.json"), onStop = vi.fn(), port = 20000 + Math.floor(Math.random() * 20000);
    const s = await startServer({ file, port, viewerDir: at("viewer"), version: "9", onStop });
    const second = await startServer({ file: at("flowlens/files.json"), port, viewerDir: at("viewer"), version: "9" });
    try {
      expect(second.url).not.toBe(s.url);
      const found = await findRunning(file, port);
      expect(found).toMatchObject({ url: s.url, version: "9" });
      expect(await findRunning(at("other.json"), port)).toBeNull();
      expect((await fetch(`${s.url}/__stop`, { method: "POST" })).status).toBe(403);
      expect((await fetch(`${s.url}/__stop`, { headers: { "x-flowlens": "stop" } })).status).toBe(403);
      expect(onStop).not.toHaveBeenCalled();
      await found!.stop();
      expect(onStop).toHaveBeenCalledOnce();
    } finally { s.close(); second.close(); }
  });
  it("stops by itself once nobody is looking", async () => {
    let viewers = 1;
    const stop = vi.fn();
    stopWhenIdle(() => viewers, stop, 60);
    await new Promise((r) => setTimeout(r, 200));
    expect(stop).not.toHaveBeenCalled();
    viewers = 0;
    await vi.waitFor(() => expect(stop).toHaveBeenCalledOnce());
  });
});
