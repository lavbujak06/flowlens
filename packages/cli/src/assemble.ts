import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";

export interface AssembleResult { code: 0 | 1; output: string }

/**
 * Builds flow.json from a skeleton and per-system parts.
 * The skeleton is a full document whose top-level nodes may be stubs (no children yet).
 * For each top-level node, if `<partsDir>/<id>.json` exists it replaces the stub. A part must
 * carry the same id, so a part written for one system cannot land on another.
 */
export function runAssemble(skeletonFile: string, partsDir: string, outFile: string): AssembleResult {
  let skeleton: any;
  try { skeleton = JSON.parse(readFileSync(skeletonFile, "utf8")); }
  catch (e) { return { code: 1, output: `error cannot read the skeleton ${skeletonFile}: ${(e as Error).message}` }; }
  if (!Array.isArray(skeleton.children)) return { code: 1, output: "error the skeleton has no top-level children array" };

  const problems: string[] = [];
  const replaced: string[] = [];
  const stubs: string[] = [];
  skeleton.children = skeleton.children.map((node: any) => {
    const file = join(partsDir, `${node.id}.json`);
    if (!existsSync(file)) { if (node.kind !== "module" && node.kind !== "actor") stubs.push(node.id); return node; }
    let part: any;
    try { part = JSON.parse(readFileSync(file, "utf8")); }
    catch (e) { problems.push(`${file} is not valid JSON: ${(e as Error).message}`); return node; }
    if (part.id !== node.id) { problems.push(`${file} has id "${part.id}" but should have "${node.id}"`); return node; }
    if (part.kind === "module" || part.kind === "actor") { problems.push(`${file} is a ${part.kind}; a part replaces a system, feature or step`); return node; }
    replaced.push(node.id);
    return part;
  });

  if (problems.length) return { code: 1, output: problems.map((p) => `error ${p}`).join("\n") };
  writeFileSync(outFile, JSON.stringify(skeleton, null, 2) + "\n");
  const tail = stubs.length ? `\nwarning no part found for: ${stubs.join(", ")} (left as they are in the skeleton)` : "";
  return { code: 0, output: `assembled ${outFile}: replaced ${replaced.length} node${replaced.length === 1 ? "" : "s"} (${replaced.join(", ") || "none"}).${tail}` };
}
