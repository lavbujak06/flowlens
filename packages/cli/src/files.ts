import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, posix, relative, resolve, sep } from "node:path";

const SOURCE = /\.(tsx?|jsx?|mjs|cjs|mts|cts|py|rb|go|rs|java|kt|swift|php|cs|c|cc|cpp|h|hpp|dart|ex|exs|scala|lua|vue|svelte|astro|html|ejs|hbs|sql|prisma|graphql|gql|proto|sh)$/i;
const NOT_LOGIC = /(^|\/)(node_modules|vendor|dist|build|out|target|coverage|__pycache__|__tests__|__mocks__|tests?|e2e|fixtures|venv|flowlens)\/|(^|\/)\.[^/]+\/|\.(test|spec|stories|min|config|d)\.[a-z]+$|(^|\/)(test_[^/]*|[^/]*_test|conftest)\.[a-z]+$/i;

export const isSource = (path: string) => SOURCE.test(path) && !NOT_LOGIC.test(path);

/** How the project's files are written in the map: from the top of the project, with forward slashes. */
export const tidy = (path: string) => posix.normalize(path.split(sep).join("/")).replace(/^\.\//, "").replace(/\/$/, "");

/** Every file of the project that could hold logic. Follows .gitignore when the project uses git. */
export function sourceFiles(root: string): string[] {
  let all: string[];
  try {
    all = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], { cwd: root, encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] }).split("\0");
  } catch {
    all = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name), path = tidy(relative(root, full));
        if (entry.isDirectory()) { if (!NOT_LOGIC.test(`${path}/`)) walk(full); }
        else if (entry.isFile()) all.push(path);
      }
    };
    walk(root);
  }
  return [...new Set(all)].filter(isSource).sort();
}

/**
 * A fingerprint of a file or folder, or null when it is not there.
 * Line endings, blank lines and spaces at the end of a line do not count: git changes the first on Windows,
 * and none of them change what the code does.
 */
export function fingerprint(root: string, path: string): string | null {
  const full = resolve(root, path);
  // A map can come from someone else's repo, so it does not get to look outside the project.
  if (full !== root && !full.startsWith(root + sep)) return null;
  const hash = createHash("sha256");
  try {
    if (statSync(full).isDirectory()) {
      const inside = readdirSync(full).sort().filter((name) => name !== "node_modules" && !name.startsWith("."));
      inside.forEach((name) => hash.update(`${name}:${fingerprint(root, join(path, name))}\n`));
    } else hash.update(readFileSync(full, "latin1").replace(/[ \t\r]+$/gm, "").replace(/\n{2,}/g, "\n").trim());
  } catch { return null; }
  return hash.digest("hex").slice(0, 12);
}

/** Whether a name still appears in a file. Null when the file is not there. */
export function mentions(root: string, path: string, text: string): boolean | null {
  const full = resolve(root, path);
  if (!full.startsWith(root + sep)) return null;
  try { return readFileSync(full, "utf8").includes(text); } catch { return null; }
}

export function changedAt(root: string, path: string): number {
  try { return statSync(resolve(root, path)).mtimeMs; } catch { return 0; }
}
