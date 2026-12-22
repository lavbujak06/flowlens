import { FlowDocumentSchema } from "./zod.js";
import { crossCheck, type Issue } from "./checks.js";
import type { FlowDocument } from "./types.js";

export interface ValidationResult {
  ok: boolean;
  /** The map can be drawn, even if it has quality errors that should be fixed. */
  viewable: boolean;
  doc?: FlowDocument;
  issues: Issue[];
}

/** Schema first; cross-checks only run if the shape is valid. */
export function validateFlow(input: unknown): ValidationResult {
  const parsed = FlowDocumentSchema.safeParse(input);
  if (!parsed.success) {
    const issues: Issue[] = parsed.error.issues.map((i) => ({
      level: "error",
      path: "$" + i.path.map((p) => (typeof p === "number" ? `[${p}]` : `.${p}`)).join(""),
      message: i.message,
    }));
    return { ok: false, viewable: false, issues };
  }
  const issues = crossCheck(parsed.data);
  const errors = issues.filter((i) => i.level === "error");
  return { ok: errors.length === 0, viewable: errors.every((i) => i.quality), doc: parsed.data, issues };
}
