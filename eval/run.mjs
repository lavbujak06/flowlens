#!/usr/bin/env node
// Runs the flowlens skill with Claude Code on a case several times and scores each run.
//   node eval/run.mjs <case> [--runs 3] [--plugin ./plugin] [--out /tmp/flowlens-eval] [--label name]
// Needs: the `claude` CLI signed in, `git`, and a built plugin (npm run build).
import { mkdirSync, readFileSync, writeFileSync, existsSync, cpSync, rmSync } from "node:fs";
import { execFileSync, spawn } from "node:child_process";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { accuracy } from "./accuracy.mjs";
import { score, quizShape } from "./score.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const args = process.argv.slice(2);
const opt = (name, dflt) => {
  const i = args.indexOf("--" + name);
  return i >= 0 ? args[i + 1] : dflt;
};
const caseName = args[0];
if (!caseName || caseName.startsWith("--")) {
  console.error("usage: run.mjs <case> [--runs n] [--plugin dir] [--out dir] [--label name]");
  process.exit(1);
}
const runs = Number(opt("runs", 3));
const pluginDir = resolve(opt("plugin", join(root, "plugin")));
const out = resolve(opt("out", "/tmp/flowlens-eval"));
const label = opt("label", "run");
const caseFile = join(here, "cases", `${caseName}.json`);
const testCase = JSON.parse(readFileSync(caseFile, "utf8"));
const cli = join(pluginDir, "lib/flowlens.mjs");
if (!existsSync(cli)) {
  console.error("No built plugin there. Run: npm run build");
  process.exit(1);
}

// One pinned, sanitized copy of the project; every run works on its own copy of it.
const base = join(out, `${caseName}-source`);
if (!existsSync(base)) {
  mkdirSync(out, { recursive: true });
  execFileSync("git", ["clone", "-q", testCase.repo, base], { stdio: "inherit" });
  execFileSync("git", ["-C", base, "checkout", "-q", testCase.commit]);
  rmSync(join(base, ".git"), { recursive: true, force: true });
  execFileSync("node", [join(here, "sanitize.mjs"), base, caseFile], { stdio: "inherit" });
}

const prompt = "Use the flowlens:map skill to map how this whole project works, then the flowlens:security skill to check all of it. Do not run flowlens open.";
const tools = "Read,Glob,Grep,Write,Edit,Agent,Task,Bash(flowlens:*),Bash(ls:*),Bash(find:*),Bash(wc:*)";

function one(n) {
  return new Promise((done) => {
    const dir = join(out, `${caseName}-${label}-${n}`);
    rmSync(dir, { recursive: true, force: true });
    cpSync(base, dir, { recursive: true });
    const t0 = Date.now();
    const p = spawn("claude", ["-p", prompt, "--plugin-dir", pluginDir, "--permission-mode", "acceptEdits", "--allowedTools", tools, "--output-format", "json"], { cwd: dir, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    p.stdout.on("data", (d) => (stdout += d));
    p.on("close", () => {
      const secs = Math.round((Date.now() - t0) / 1000);
      let meta = {};
      try { meta = JSON.parse(stdout); } catch { /* keep empty */ }
      const result = { run: n, secs, costUsd: meta.total_cost_usd ?? null, turns: meta.num_turns ?? null, outputTokens: meta.usage?.output_tokens ?? null };
      const file = join(dir, "flowlens/map.json"), findings = join(dir, ".flowlens/findings.json");
      if (!existsSync(file)) { done({ ...result, valid: false, error: "no map saved" }); return; }
      let v = "";
      try { v = execFileSync("node", [cli, "validate", file], { encoding: "utf8" }); result.valid = true; }
      catch (e) { v = String(e.stdout ?? e.message); result.valid = false; }
      result.notFoundWarnings = (v.match(/not found/g) ?? []).length;
      try {
        const flow = JSON.parse(readFileSync(file, "utf8"));
        flow.vulnerabilities = existsSync(findings) ? JSON.parse(readFileSync(findings, "utf8")).findings : [];
        result.accuracy = Object.fromEntries(Object.entries(accuracy(dir, flow)).map(([what, r]) => [what, r.score]));
        Object.assign(result, score(flow, testCase), { quiz: quizShape(flow) });
      } catch (e) { result.error = String(e); }
      done(result);
    });
  });
}

const results = await Promise.all(Array.from({ length: runs }, (_, i) => one(i + 1)));
writeFileSync(join(out, `${caseName}-${label}.json`), JSON.stringify({ case: caseName, label, plugin: pluginDir, runs: results }, null, 2));
const rows = results.map((r) => `| ${r.run} | ${r.valid ? "yes" : "NO"} | ${r.found ?? "-"}/${r.expected ?? "-"} | ${r.findings ?? "-"} | ${r.unlisted?.length ?? "-"} | ${r.policyViolations?.length ?? "-"} | $${r.costUsd?.toFixed(2) ?? "-"} | ${r.secs}s |`);
console.log(`\n${caseName} (${label})\n| run | valid | found | findings | unlisted | policy-excluded | cost | time |\n|---|---|---|---|---|---|---|---|\n${rows.join("\n")}`);
const missed = {};
results.forEach((r) => (r.missedIds ?? []).forEach((m) => (missed[m] = (missed[m] ?? 0) + 1)));
console.log("missed (number of runs that missed it):", JSON.stringify(missed));
