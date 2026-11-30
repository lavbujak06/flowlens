import { readFileSync } from "node:fs";
import { validateFlow, type Issue } from "@flowlens/schema";

const useColor = !process.env.NO_COLOR && process.stdout.isTTY;
const paint = (code: number) => (s: string) => (useColor ? `\x1b[${code}m${s}\x1b[0m` : s);
const red = paint(31), yellow = paint(33), green = paint(32), dim = paint(2);

export interface ValidateResult { code: 0 | 1; output: string }

export function formatIssues(issues: Issue[]): string {
  return issues
    .map((i) => `  ${i.level === "error" ? red("error  ") : yellow("warning")} ${dim(i.path)}\n          ${i.message}`)
    .join("\n");
}

/** Reads and checks a flow.json. Never throws: problems come back as output with code 1. */
export function runValidate(file: string): ValidateResult {
  let raw: string;
  try { raw = readFileSync(file, "utf8"); }
  catch { return { code: 1, output: `${red("error")} cannot read ${file}` }; }

  let json: unknown;
  try { json = JSON.parse(raw); }
  catch (e) { return { code: 1, output: `${red("error")} ${file} is not valid JSON: ${(e as Error).message}` }; }

  const result = validateFlow(json);
  const errors = result.issues.filter((i) => i.level === "error");
  const warnings = result.issues.filter((i) => i.level === "warning");

  if (!result.ok) {
    return {
      code: 1,
      output: `${formatIssues(result.issues)}\n\n${red(`${errors.length} error${errors.length === 1 ? "" : "s"}`)}${warnings.length ? `, ${warnings.length} warning${warnings.length === 1 ? "" : "s"}` : ""}. Fix the errors and run validate again.`,
    };
  }
  const tail = warnings.length ? `\n${formatIssues(warnings)}\n` : "";
  return { code: 0, output: `${green("OK")} ${file} is valid.${tail}` };
}
