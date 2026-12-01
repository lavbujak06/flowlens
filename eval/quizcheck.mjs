#!/usr/bin/env node
// Checks that quiz answers can be derived from the code.
//   node eval/quizcheck.mjs <flow.json> <projectDir> [--n 12] [--seed 1]
// For a sample of questions, a fresh `claude -p` (read-only tools, no answer or explanation shown)
// answers from the project's files. A mismatch means the question is ambiguous, wrong, or
// not answerable from the code. Prints a table and the mismatches.
import { readFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { resolve } from "node:path";

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf("--" + n); return i >= 0 ? args[i + 1] : d; };
const [flowFile, dirArg] = args;
if (!flowFile || !dirArg || flowFile.startsWith("--")) {
  console.error("usage: quizcheck.mjs <flow.json> <projectDir> [--n 12]");
  process.exit(1);
}
const dir = resolve(dirArg);
const n = Number(opt("n", 12));
const flow = JSON.parse(readFileSync(flowFile, "utf8"));

const qs = [];
const walk = (s, path) => {
  const names = Object.fromEntries((s.children ?? []).map((c) => [c.id, c.label]));
  (s.quiz ?? []).forEach((q) => qs.push({ q, path, names }));
  (s.children ?? []).forEach((c) => walk(c, [...path, c.label]));
};
walk(flow, [flow.title ?? "project"]);

// deterministic spread over the list
const step = Math.max(1, Math.floor(qs.length / n));
const picked = qs.filter((_, i) => i % step === 0).slice(0, n);

const ask = ({ q, path, names }) =>
  new Promise((done) => {
    const focus = (q.focusNodeIds ?? []).map((id) => names[id] ?? id).join(", ");
    const prompt =
      `You are answering a multiple-choice question about the project in this folder. Read the code to decide. ` +
      `Area: ${path.join(" > ")}. Focus: ${focus}.\n\nQuestion: ${q.prompt}\n` +
      q.options.map((o) => `${o.id}) ${o.text}`).join("\n") +
      `\n\nReply with only JSON: {"answer": "<option id>", "derivable": true|false, "why": "one sentence"}. ` +
      `Set derivable to false if the code does not settle it or more than one option is defensible.`;
    const p = spawn("claude", ["-p", prompt, "--allowedTools", "Read,Glob,Grep", "--output-format", "json"], { cwd: dir, stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    p.stdout.on("data", (d) => (out += d));
    p.on("close", () => {
      let meta = {};
      let ans = {};
      try { meta = JSON.parse(out); ans = JSON.parse((meta.result ?? "").match(/\{[\s\S]*\}/)?.[0] ?? "{}"); } catch { /* leave empty */ }
      done({ id: q.id, question: q.prompt, expected: q.answerId, got: ans.answer, derivable: ans.derivable, why: ans.why, cost: meta.total_cost_usd ?? 0 });
    });
  });

const results = [];
for (let i = 0; i < picked.length; i += 4) results.push(...(await Promise.all(picked.slice(i, i + 4).map(ask))));
const ok = results.filter((r) => r.got === r.expected && r.derivable !== false);
console.log(`quiz answerability: ${ok.length}/${results.length} answered correctly and derivable (of ${qs.length} questions in the file), cost $${results.reduce((a, r) => a + r.cost, 0).toFixed(2)}`);
for (const r of results.filter((r) => !ok.includes(r))) console.log(`- ${r.question}\n    expected ${r.expected}, got ${r.got}, derivable ${r.derivable}: ${r.why ?? "(no answer)"}`);
