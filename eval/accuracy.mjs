#!/usr/bin/env node
// Scores a map against the code it describes, without AI and without an answer key.
//   node eval/accuracy.mjs <project> [map.json]      (the map defaults to <project>/flowlens/map.json)
// It checks the parts that can be checked by looking them up: files, proofs and arrows. It cannot judge the texts.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, posix, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";

const SOURCE = /\.(tsx?|jsx?|mjs|cjs|py|rb|go|rs|java|kt|php|cs|dart|vue|svelte|astro|html|ejs|sql)$/i;
const SKIP = /(^|\/)(node_modules|vendor|dist|build|target|tests?|e2e|docs?|flowlens|__pycache__)(\/|$)|(^|\/)\.[^/]+|\.(test|spec|min|config|d)\.[a-z]+$/i;

function sourceFiles(root) {
  const out = [];
  const walk = (dir) => readdirSync(dir, { withFileTypes: true }).forEach((e) => {
    const full = join(dir, e.name), path = relative(root, full).split(sep).join("/");
    if (SKIP.test(path)) return;
    if (e.isDirectory()) walk(full);
    // A program without an extension, such as bin/tool, starts with #!.
    else if (e.isFile() && (SOURCE.test(path) || (!path.split("/").pop().includes(".") && readFileSync(full, "latin1").startsWith("#!")))) out.push(path);
  });
  walk(root);
  return out;
}

/** Which files name which other files, in an import or in a text such as a template's name. */
export function references(root, files) {
  const known = new Set(files), links = new Map(files.map((f) => [f, new Set()]));
  for (const file of files) {
    const text = readFileSync(join(root, file), "utf8"), dir = posix.dirname(file), add = (to) => { if (to !== file && known.has(to)) links.get(file).add(to); };
    for (const [, name] of text.matchAll(/["'`]([^"'`\n]{2,120})["'`]/g)) {
      const clean = name.replace(/^@\//, "src/").replace(/[?#].*$/, "");
      const near = posix.normalize(posix.join(dir, clean));
      if (/^\.{1,2}\//.test(name) || name === "." || name === "..") for (const end of ["", ".ts", ".tsx", ".js", ".jsx", ".mjs", ".json", "/index.ts", "/index.tsx", "/index.js"]) add(near + end), add(near.replace(/\.js$/, ".ts") + end);
      else if (/[\w-]\.\w{2,6}$|\//.test(clean)) files.filter((f) => f === clean || f.endsWith(`/${clean}`) || f.replace(/\.\w+$/, "") === clean).forEach(add);
    }
    if (!file.endsWith(".py")) continue;
    // from . import db  |  from .db import get_db  |  from app.db import x  |  import app.db
    for (const [, dots, from, names] of text.matchAll(/^\s*from\s+(\.*)([\w.]*)\s+import\s+\(?([\w ,*]+)/gm)) {
      let base = dots ? dir : "";
      for (let i = 1; i < dots.length; i++) base = posix.dirname(base);
      const target = posix.normalize(posix.join(base || ".", from.replaceAll(".", "/")));
      const tails = [`${target}.py`, `${target}/__init__.py`, ...names.split(",").map((n) => posix.join(target, `${n.trim().split(" ")[0]}.py`))];
      files.filter((f) => tails.some((t) => f === t || (!dots && f.endsWith(`/${t}`)))).forEach(add);
    }
    for (const [, name] of text.matchAll(/^\s*import\s+([\w.]+)/gm)) files.filter((f) => f === `${name.replaceAll(".", "/")}.py`).forEach(add);
  }
  return links;
}

const filesOf = (n) => (n.kind === "actor" ? [] : [...(n.files ?? []), ...(n.children ?? []).flatMap(filesOf)]);
const part = (n) => ({ hits: n.hits, of: n.of, score: n.of ? n.hits / n.of : null });

export function accuracy(root, map) {
  const files = sourceFiles(root), links = references(root, files), nodes = new Map(), arrows = [], levels = [];
  const walk = (scope) => {
    if (scope.children) levels.push(scope);
    (scope.edges ?? []).forEach((e) => arrows.push(e));
    (scope.children ?? []).forEach((n) => { nodes.set(n.id, n); walk(n); });
  };
  walk(map);
  /** The source files a part stands for. It may name a folder. */
  const owned = (n) => { const named = filesOf(n); return files.filter((f) => named.some((x) => f === x || f.startsWith(`${x.replace(/\/$/, "")}/`))); };
  const linked = (a, b) => a.some((x) => b.some((y) => links.get(x)?.has(y) || links.get(y)?.has(x)));

  const named = [...new Set([...nodes.values()].flatMap((n) => (n.kind === "actor" ? [] : n.files ?? [])))];
  const missingFiles = named.filter((f) => !existsSync(join(root, f)));
  const proofFails = arrows.filter((e) => {
    const full = e.proof && resolve(root, e.proof.file);
    return !full || !full.startsWith(resolve(root) + sep) || !existsSync(full) || statSync(full).isDirectory() || !readFileSync(full, "utf8").includes(e.proof.text);
  });

  // An arrow between two parts that both have code should have a trace of one in the other,
  // or both be named by a third file, which is how one file hands work from one helper to the next.
  const between = arrows.filter((e) => owned(nodes.get(e.from)).length && owned(nodes.get(e.to)).length);
  const unbacked = between.filter((e) => {
    const a = owned(nodes.get(e.from)), b = owned(nodes.get(e.to));
    return !linked(a, b) && !a.some((x) => b.includes(x)) && !files.some((f) => linked([f], a) && linked([f], b));
  });

  // The other way round: parts whose files use each other should have an arrow.
  const missing = [];
  let pairs = 0;
  for (const { children, edges = [] } of levels) for (let i = 0; i < children.length; i++) for (let j = i + 1; j < children.length; j++) {
    const [a, b] = [children[i], children[j]];
    if (!linked(owned(a), owned(b))) continue;
    pairs++;
    if (!edges.some((e) => (e.from === a.id && e.to === b.id) || (e.from === b.id && e.to === a.id))) missing.push(`${a.id} and ${b.id}`);
  }
  const covered = new Set([...nodes.values()].flatMap((n) => owned(n))), left = files.filter((f) => !covered.has(f) && !(map.notMapped ?? []).some((g) => f.startsWith(g.name.replace(/\/?\**$/, "")) || g.name.includes(f)));
  return {
    "files the map names exist": { ...part({ hits: named.length - missingFiles.length, of: named.length }), wrong: missingFiles },
    "source files on the map or listed as left out": { ...part({ hits: files.length - left.length, of: files.length }), wrong: left },
    "arrows whose proof is in the code": { ...part({ hits: arrows.length - proofFails.length, of: arrows.length }), wrong: proofFails.map((e) => e.id) },
    "arrows between files that really use each other": { ...part({ hits: between.length - unbacked.length, of: between.length }), wrong: unbacked.map((e) => e.id) },
    "parts that use each other have an arrow": { ...part({ hits: pairs - missing.length, of: pairs }), wrong: missing },
  };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [project, given] = process.argv.slice(2);
  if (!project) { console.error("usage: accuracy.mjs <project> [map.json]"); process.exit(1); }
  const root = resolve(project), result = accuracy(root, JSON.parse(readFileSync(given ? resolve(given) : join(root, "flowlens/map.json"), "utf8")));
  for (const [what, r] of Object.entries(result)) {
    console.log(`${r.score === null ? "  -" : `${String(Math.round(r.score * 100)).padStart(3)}%`}  ${what} (${r.hits} of ${r.of})`);
    if (r.wrong.length) console.log(`      not: ${r.wrong.slice(0, 12).join(", ")}${r.wrong.length > 12 ? ` and ${r.wrong.length - 12} more` : ""}`);
  }
}
