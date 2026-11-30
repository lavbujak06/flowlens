import { describe, it, expect, afterEach } from "vitest";
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { runValidate } from "../src/validate.js";
import { startServer } from "../src/serve.js";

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
});
