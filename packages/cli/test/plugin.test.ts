import { describe, it, expect } from "vitest";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { version } from "../package.json";

// These check the plugin people install from GitHub, as it is committed.
const plugin = fileURLToPath(new URL("../../../plugin", import.meta.url));
const flowlens = (...args: string[]) => execFileSync(join(plugin, "bin/flowlens"), args, { encoding: "utf8" });
const skill = join(plugin, "skills/map");

describe("plugin", () => {
  it("has the same version as the command", () => {
    const manifest = JSON.parse(readFileSync(join(plugin, ".claude-plugin/plugin.json"), "utf8"));
    expect(manifest.version).toBe(version);
    expect(flowlens("--version").trim()).toBe(version);
  });
  it("runs its own command on the example the skill points to", () => {
    expect(flowlens("validate", join(skill, "references/example.flow.json"))).toContain("is valid");
  });
  it("never tells Claude to fetch flowlens from npm", () => {
    const files = ["SKILL.md", ...readdirSync(join(skill, "references")).map((f) => `references/${f}`)];
    for (const f of files) expect(readFileSync(join(skill, f), "utf8"), f).not.toContain("npx flowlens");
  });
  it("points only to reference files that exist", () => {
    const named = [...readFileSync(join(skill, "SKILL.md"), "utf8").matchAll(/`(references\/[^`]+)`/g)].map((m) => m[1]!);
    expect(named.length).toBeGreaterThan(0);
    for (const f of named) expect(() => readFileSync(join(skill, f))).not.toThrow();
  });
});
