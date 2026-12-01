// Prepares a deliberately vulnerable teaching repo for scoring: removes the write-ups,
// the tutorial pages and every code comment, so the agent has to find problems in the code
// instead of reading the answers. Usage: node eval/sanitize.mjs <dir> <case.json>
import { readFileSync, writeFileSync, rmSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, extname } from "node:path";
import { transformSync } from "esbuild";

const [dir, caseFile] = process.argv.slice(2);
if (!dir || !caseFile) { console.error("usage: sanitize.mjs <dir> <case.json>"); process.exit(1); }
const c = JSON.parse(readFileSync(caseFile, "utf8"));

for (const p of c.remove ?? []) rmSync(join(dir, p), { recursive: true, force: true });

const skip = new Set([".git", "node_modules"]);
let stripped = 0;
const walk = (d) => {
  for (const name of readdirSync(d)) {
    if (skip.has(name)) continue;
    const full = join(d, name);
    if (statSync(full).isDirectory()) { walk(full); continue; }
    const ext = extname(name);
    if (ext === ".js" || ext === ".cjs" || ext === ".mjs") {
      try {
        const out = transformSync(readFileSync(full, "utf8"), { loader: "js", legalComments: "none", minifyWhitespace: false, target: "esnext" });
        // esbuild keeps a few comments in odd places; drop what is left.
        const code = out.code.replace(/\/\*[\s\S]*?\*\//g, "").split("\n").filter((l) => !/^\s*\/\//.test(l)).map((l) => l.replace(/\s+\/\/ .*$/, "")).join("\n");
        writeFileSync(full, code); stripped++;
      } catch { /* leave a file we cannot parse as it is */ }
    } else if (ext === ".html" || ext === ".ejs") {
      writeFileSync(full, readFileSync(full, "utf8").replace(/<!--[\s\S]*?-->/g, "").replace(/<%#[\s\S]*?%>/g, ""));
    }
  }
};
walk(dir);
// Rename the app so its name does not announce that it is deliberately vulnerable.
const textExt = new Set([".js", ".json", ".html", ".ejs", ".md", ".yml", ".yaml", ".txt", ""]);
const scrub = (d) => {
  for (const name of readdirSync(d)) {
    if (skip.has(name)) continue;
    const full = join(d, name);
    if (statSync(full).isDirectory()) { scrub(full); continue; }
    if (!textExt.has(extname(name)) || name === "package-lock.json") continue;
    let t = readFileSync(full, "utf8"); const before = t;
    for (const [from, to] of c.scrub ?? []) t = t.split(from).join(to);
    if (t !== before) writeFileSync(full, t);
  }
};
scrub(dir);
for (const [file, text] of Object.entries(c.replaceFiles ?? {})) writeFileSync(join(dir, file), text);
console.log(`sanitized ${dir}: removed ${(c.remove ?? []).length} paths, stripped comments in ${stripped} JS files`);
