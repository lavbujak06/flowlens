#!/usr/bin/env node
// Rescores saved runs without calling the model:  node eval/rescore.mjs <case> <label> [--out dir]
// Useful after you change a case's expected list or the scorer.
import { readFileSync, existsSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { score, quizShape } from "./score.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const [caseName, label] = process.argv.slice(2);
const oi = process.argv.indexOf("--out");
const out = resolve(oi >= 0 ? process.argv[oi + 1] : "/tmp/flowlens-eval");
if (!caseName || !label) { console.error("usage: rescore.mjs <case> <label> [--out dir]"); process.exit(1); }
const testCase = JSON.parse(readFileSync(join(here, "cases", `${caseName}.json`), "utf8"));
for (let n = 1; ; n++) {
  const file = join(out, `${caseName}-${label}-${n}`, "flow.json");
  if (!existsSync(file)) break;
  const flow = JSON.parse(readFileSync(file, "utf8"));
  const s = score(flow, testCase);
  console.log(`run ${n}: found ${s.found}/${s.expected}, findings ${s.findings}, unlisted ${s.unlisted.length}, policy-excluded ${s.policyViolations.length}, quiz ${JSON.stringify(quizShape(flow).answerPositions)}`);
  s.unlisted.forEach((u) => console.log("   unlisted:", u));
  s.policyViolations.forEach((u) => console.log("   excluded:", u));
  if (s.missedIds.length) console.log("   missed:", s.missedIds.join(", "));
}
