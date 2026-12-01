import { describe, it, expect, afterEach } from "vitest";
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { request } from "node:http";
import { renameSync } from "node:fs";
import { runValidate } from "../src/validate.js";
import { startServer } from "../src/serve.js";
import { runAssemble } from "../src/assemble.js";

const example = fileURLToPath(new URL("../../../examples/voice-notes.flow.json", import.meta.url));
const tmp = () => mkdtempSync(join(tmpdir(), "flowlens-"));

describe("validate", () => {
  it("accepts the example", () => {
    const r = runValidate(example);
    expect(r.code).toBe(0);
    expect(r.output).toContain("is valid");
  });
  it("reports a missing file", () => {
    const r = runValidate(join(tmp(), "nope.json"));
    expect(r.code).toBe(1);
    expect(r.output).toContain("cannot read");
  });
  it("reports invalid JSON", () => {
    const f = join(tmp(), "bad.json");
    writeFileSync(f, "{ not json");
    const r = runValidate(f);
    expect(r.code).toBe(1);
    expect(r.output).toContain("not valid JSON");
  });
  it("lists errors with their paths and exits 1", () => {
    const doc = JSON.parse(readFileSync(example, "utf8"));
    doc.children[0].icon = "rocket";
    doc.vulnerabilities[0].nodeId = "ghost";
    const f = join(tmp(), "broken.json");
    writeFileSync(f, JSON.stringify(doc));
    const r = runValidate(f);
    expect(r.code).toBe(1);
    expect(r.output).toContain("$.children[0].icon");
    expect(r.output).toMatch(/\d+ errors?/);
  });
});

describe("file check", () => {
  it("warns about files that are not on disk but still passes", () => {
    const r = runValidate(example);
    expect(r.code).toBe(0);
    expect(r.output).toContain("not found");
  });
  it("is quiet when every named file exists", () => {
    const dir = tmp();
    const doc = JSON.parse(readFileSync(example, "utf8"));
    const files: string[] = [];
    const walk = (nodes: any[]) => nodes.forEach((n) => { if (n.files) files.push(...n.files); if (n.children) walk(n.children); });
    walk(doc.children);
    doc.vulnerabilities.forEach((v: any) => files.push(...v.files));
    for (const f of new Set(files)) { mkdirSync(join(dir, f, ".."), { recursive: true }); writeFileSync(join(dir, f), "x"); }
    const file = join(dir, "flow.json");
    writeFileSync(file, JSON.stringify(doc));
    const r = runValidate(file);
    expect(r.code).toBe(0);
    expect(r.output).not.toContain("not found");
  });
});

describe("assemble", () => {
  const setup = () => {
    const dir = tmp();
    const doc = JSON.parse(readFileSync(example, "utf8"));
    const target = doc.children.find((c: any) => c.children);
    const whole = JSON.parse(JSON.stringify(target));
    delete target.children; delete target.edges; delete target.quiz;
    mkdirSync(join(dir, "parts"));
    writeFileSync(join(dir, "skeleton.json"), JSON.stringify(doc));
    return { dir, id: target.id as string, whole };
  };

  it("replaces a stub with its part and the result validates", () => {
    const { dir, id, whole } = setup();
    writeFileSync(join(dir, "parts", `${id}.json`), JSON.stringify(whole));
    const r = runAssemble(join(dir, "skeleton.json"), join(dir, "parts"), join(dir, "flow.json"));
    expect(r.code).toBe(0);
    expect(r.output).toContain(id);
    expect(runValidate(join(dir, "flow.json")).code).toBe(0);
  });
  it("refuses a part whose id does not match", () => {
    const { dir, id, whole } = setup();
    writeFileSync(join(dir, "parts", `${id}.json`), JSON.stringify({ ...whole, id: "other-id" }));
    const r = runAssemble(join(dir, "skeleton.json"), join(dir, "parts"), join(dir, "flow.json"));
    expect(r.code).toBe(1);
    expect(r.output).toContain("should have");
  });
  it("leaves a stub alone and says so when no part exists", () => {
    const { dir, id } = setup();
    const r = runAssemble(join(dir, "skeleton.json"), join(dir, "parts"), join(dir, "flow.json"));
    expect(r.code).toBe(0);
    expect(r.output).toContain("no part found");
    expect(r.output).toContain(id);
  });
  it("reports a part that is not valid JSON", () => {
    const { dir, id } = setup();
    writeFileSync(join(dir, "parts", `${id}.json`), "{ nope");
    expect(runAssemble(join(dir, "skeleton.json"), join(dir, "parts"), join(dir, "flow.json")).code).toBe(1);
  });
});

describe("server", () => {
  let close: (() => void) | undefined;
  afterEach(() => close?.());

  async function boot() {
    const dir = tmp();
    const viewerDir = join(dir, "viewer");
    mkdirSync(join(viewerDir, "assets"), { recursive: true });
    writeFileSync(join(viewerDir, "index.html"), "<html>viewer</html>");
    writeFileSync(join(viewerDir, "assets", "a.js"), "console.log(1)");
    writeFileSync(join(dir, "secret.txt"), "top secret");
    const file = join(dir, "flow.json");
    writeFileSync(file, readFileSync(example));
    const s = await startServer({ file, port: 0, viewerDir });
    close = s.close;
    return { url: s.url, file };
  }

  it("serves the viewer, assets and the live flow.json", async () => {
    const { url, file } = await boot();
    expect(await (await fetch(url + "/")).text()).toContain("viewer");
    const js = await fetch(url + "/assets/a.js");
    expect(js.headers.get("content-type")).toContain("javascript");
    const flow = await (await fetch(url + "/flow.json")).json();
    expect(flow.project.name).toBe("VoiceNotes");
    writeFileSync(file, JSON.stringify({ ...flow, title: "Changed" }));
    expect((await (await fetch(url + "/flow.json")).json()).title).toBe("Changed");
  });

  it("falls back to index.html for unknown paths", async () => {
    const { url } = await boot();
    expect(await (await fetch(url + "/some/page")).text()).toContain("viewer");
  });

  it("never serves files outside the viewer folder", async () => {
    const { url } = await boot();
    for (const p of ["/../secret.txt", "/%2e%2e/secret.txt", "/..%2fsecret.txt"]) {
      const res = await fetch(url + p);
      expect(await res.text()).not.toContain("top secret");
    }
  });

  it("only listens on loopback", async () => {
    const { url } = await boot();
    expect(url).toMatch(/^http:\/\/localhost:\d+$/);
  });

  it("tells open pages when the file changes", async () => {
    const { url, file } = await boot();
    const res = await fetch(url + "/__events");
    const reader = res.body!.getReader();
    await reader.read(); // the "retry" preamble
    writeFileSync(file, readFileSync(example));
    const got = await Promise.race([
      reader.read().then((r) => new TextDecoder().decode(r.value)),
      new Promise<string>((ok) => setTimeout(() => ok("timeout"), 3000)),
    ]);
    expect(got).toContain("changed");
    await reader.cancel();
  });

  const raw = (url: string, path: string, host?: string) => new Promise<{ status: number; body: string }>((ok, fail) => {
    const u = new URL(url);
    const req = request({ host: "127.0.0.1", port: Number(u.port), path, headers: host ? { host } : undefined }, (res) => {
      let body = ""; res.on("data", (c) => (body += c)); res.on("end", () => ok({ status: res.statusCode ?? 0, body }));
    });
    req.on("error", fail); req.end();
  });

  it("rejects a request whose Host is not this machine (DNS rebinding)", async () => {
    const { url } = await boot();
    const r = await raw(url, "/flow.json", "evil.example:80");
    expect(r.status).toBe(403);
    expect(r.body).not.toContain("VoiceNotes");
  });

  it("survives malformed paths and keeps serving", async () => {
    const { url } = await boot();
    for (const p of ["/%", "/%E0%A4%A", "/a%00b", "/%00"]) {
      const r = await raw(url, p);
      expect([400, 403, 200]).toContain(r.status);
    }
    expect(await (await fetch(url + "/")).text()).toContain("viewer");
  });

  it("still reloads pages after the file is replaced", async () => {
    const { url, file } = await boot();
    const res = await fetch(url + "/__events");
    const reader = res.body!.getReader();
    await reader.read();
    const tmpFile = file + ".new";
    writeFileSync(tmpFile, readFileSync(example));
    renameSync(tmpFile, file);
    const got = await Promise.race([
      reader.read().then((r) => new TextDecoder().decode(r.value)),
      new Promise<string>((ok) => setTimeout(() => ok("timeout"), 3000)),
    ]);
    expect(got).toContain("changed");
    writeFileSync(tmpFile, readFileSync(example));
    renameSync(tmpFile, file);
    const again = await Promise.race([
      reader.read().then((r) => new TextDecoder().decode(r.value)),
      new Promise<string>((ok) => setTimeout(() => ok("timeout"), 3000)),
    ]);
    expect(again).toContain("changed");
    await reader.cancel();
  });
});
