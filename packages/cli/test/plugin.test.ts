import { describe, it, expect } from "vitest";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { version } from "../package.json";

// These check the plugin people install from GitHub, as it is committed.
const plugin = fileURLToPath(new URL("../../../plugin", import.meta.url));
const flowlens = (...args: string[]) => execFileSync(join(plugin, "bin/flowlens"), args, { encoding: "utf8" });
const skills = readdirSync(join(plugin, "skills")).map((name) => join(plugin, "skills", name));
/** Every page of every skill. */
const pages = skills.flatMap((dir) => [join(dir, "SKILL.md"), ...(existsSync(join(dir, "references")) ? readdirSync(join(dir, "references")).map((f) => join(dir, "references", f)) : [])]);

describe("plugin", () => {
  it("has the same version as the command", () => {
    const manifest = JSON.parse(readFileSync(join(plugin, ".claude-plugin/plugin.json"), "utf8"));
    expect(manifest.version).toBe(version);
    expect(flowlens("--version").trim()).toBe(version);
  });
  it("runs its own command on the example the skill points to", () => {
    expect(flowlens("validate", join(plugin, "skills/map/references/example.flow.json"))).toContain("is valid");
  });
  it("never tells Claude to fetch flowlens from npm", () => {
    for (const f of pages) expect(readFileSync(f, "utf8"), f).not.toContain("npx flowlens");
  });
  it("points only to reference files that exist", () => {
    for (const dir of skills) for (const [, f] of readFileSync(join(dir, "SKILL.md"), "utf8").matchAll(/`((?:\.\.\/\w+\/)?references\/[^`]+)`/g))
      expect(existsSync(join(dir, f!)), `${dir}: ${f}`).toBe(true);
    for (const f of pages) for (const [, other] of readFileSync(f, "utf8").matchAll(/flowlens:(\w+)/g)) expect(existsSync(join(plugin, "skills", other!)), `${f}: ${other}`).toBe(true);
  });
  it("only names commands that exist", () => {
    const help = flowlens("help");
    for (const f of pages) for (const [, cmd] of readFileSync(f, "utf8").matchAll(/`flowlens (\w+)/g)) expect(help, `${f}: ${cmd}`).toContain(`flowlens ${cmd}`);
  });
});
