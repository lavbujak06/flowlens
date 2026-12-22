import { readFileSync, existsSync } from "node:fs";
import { resolve as resolvePath, isAbsolute } from "node:path";
import { validateFlow, type FlowDocument, type FlowNode, type Issue } from "@flowlens/schema";
import { filesOf, projectRoot } from "./project.js";

const useColor = !process.env.NO_COLOR && process.stdout.isTTY;
const paint = (code: number) => (s: string) => (useColor ? `\x1b[${code}m${s}\x1b[0m` : s);
const red = paint(31), yellow = paint(33), green = paint(32), dim = paint(2);

export interface ValidateResult { code: 0 | 1; output: string; viewable: boolean }

export function formatIssues(issues: Issue[]): string {
  return issues
    .map((i) => `  ${i.level === "error" ? red("error  ") : yellow("warning")} ${dim(i.path)}\n          ${i.message}`)
    .join("\n");
}

/** Warn about files the map names that are not on disk, so invented paths do not slip through. */
export function missingFileIssues(doc: FlowDocument, root: string): Issue[] {
  const issues: Issue[] = [];
  const check = (file: string, path: string) => {
    const full = isAbsolute(file) ? file : resolvePath(root, file);
    if (!existsSync(full)) issues.push({ level: "warning", path, message: `file "${file}" not found (looked in ${root}); check the path` });
  };
  const walk = (nodes: FlowNode[], path: string) =>
    nodes.forEach((n, i) => {
      const p = `${path}.children[${i}]`;
      filesOf(n).forEach((f, j) => check(f, `${p}.files[${j}]`));
      if (n.kind !== "module" && n.kind !== "actor" && n.children) walk(n.children, p);
    });
  walk(doc.children, "$");
  doc.vulnerabilities.forEach((v, i) => v.files.forEach((f, j) => check(f, `$.vulnerabilities[${i}].files[${j}]`)));
  return issues;
}

/** Reads and checks a flow.json. Never throws: problems come back as output with code 1. */
export function runValidate(file: string, root = projectRoot(file)): ValidateResult {
  let raw: string;
  try { raw = readFileSync(file, "utf8"); }
  catch { return { code: 1, output: `${red("error")} cannot read ${file}`, viewable: false }; }

  let json: unknown;
  try { json = JSON.parse(raw); }
  catch (e) { return { code: 1, output: `${red("error")} ${file} is not valid JSON: ${(e as Error).message}`, viewable: false }; }

  const result = validateFlow(json);
  if (result.doc && result.ok) result.issues.push(...missingFileIssues(result.doc, root));
  const errors = result.issues.filter((i) => i.level === "error");
  const warnings = result.issues.filter((i) => i.level === "warning");

  if (!result.ok) {
    return {
      code: 1,
      viewable: result.viewable,
      output: `${formatIssues(result.issues)}\n\n${red(`${errors.length} error${errors.length === 1 ? "" : "s"}`)}${warnings.length ? `, ${warnings.length} warning${warnings.length === 1 ? "" : "s"}` : ""}. Fix the errors and run validate again.`,
    };
  }
  const tail = warnings.length ? `\n${formatIssues(warnings)}\n\n${yellow(`${warnings.length} warning${warnings.length === 1 ? "" : "s"}`)}. The map is valid, but fix these too.\n` : "";
  return { code: 0, viewable: true, output: `${green("OK")} ${file} is valid.${tail}` };
}
