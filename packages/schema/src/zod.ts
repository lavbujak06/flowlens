import { z } from "zod";
import { ICONS } from "./icons.js";
import type { FlowNode, FlowDocument } from "./types.js";

const kebab = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "must be kebab-case");
const text = (max = 400) => z.string().min(1).max(max);

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}/, "must be an ISO date");

export const InspectorSchema = z.object({
  summary: text(), dataIn: text(), rule: text(), dataOut: text(), onFailure: text(),
}).strict();

export const EdgeSchema = z.object({
  id: kebab,
  from: kebab,
  to: kebab,
  label: text(80),
  order: z.number().int().min(1).optional(),
  condition: text(80).optional(),
  style: z.enum(["sync", "async"]).optional(),
  proof: z.object({ file: z.string().min(1), text: z.string().min(2).max(60).regex(/^[^\r\n]*$/, "must be on one line") }).strict().optional(),
}).strict();

export const QuizQuestionSchema = z.object({
  id: kebab,
  prompt: text(),
  options: z.array(z.object({ id: z.string().min(1).max(8), text: text(200) }).strict()).min(3).max(4),
  answerId: z.string(),
  explanation: text(),
  focusNodeIds: z.array(kebab),
}).strict();

export const VulnerabilitySchema = z.object({
  id: kebab,
  nodeId: kebab,
  title: text(120),
  category: z.enum(["auth", "access-control", "injection", "secrets", "xss", "data-exposure", "crypto", "config", "dependency", "business-logic"]),
  severity: z.enum(["low", "medium", "high", "critical"]),
  confidence: z.enum(["medium", "high"]),
  whatIsWrong: text(600),
  whyDangerous: text(600),
  howToFix: text(600),
  files: z.array(z.string()),
}).strict();

const baseShape = {
  id: kebab,
  label: z.string().min(1).max(32),
  icon: z.enum(ICONS),
  inspector: InspectorSchema,
};

export const NodeSchema: z.ZodType<FlowNode> = z.lazy(() =>
  z.discriminatedUnion("kind", [
    z.object({ ...baseShape, kind: z.literal("actor") }).strict(),
    z.object({ ...baseShape, kind: z.literal("module"), files: z.array(z.string().min(1)).min(1) }).strict(),
    z.object({
      ...baseShape,
      kind: z.enum(["system", "feature", "step"]),
      files: z.array(z.string().min(1)).min(1).optional(),
      children: z.array(NodeSchema).min(2).max(9).optional(),
      edges: z.array(EdgeSchema).optional(),
      quiz: z.array(QuizQuestionSchema).max(5).optional(),
    }).strict(),
  ]),
) as z.ZodType<FlowNode>;

export const FlowDocumentSchema: z.ZodType<FlowDocument> = z.object({
  $schema: z.string().optional(),
  schemaVersion: z.literal("1.0"),
  title: text(80),
  question: text(300),
  scope: z.enum(["project", "feature"]),
  generatedAt: isoDate,
  project: z.object({ name: text(80), stack: z.array(z.string()) }).strict(),
  // The viewer folds small parts away on a big top level, so it can hold more than the levels below it.
  children: z.array(NodeSchema).min(2).max(30),
  edges: z.array(EdgeSchema),
  quiz: z.array(QuizQuestionSchema).min(2).max(5),
  // Left out of the map that is saved in the repo. Findings live in a private file beside it.
  vulnerabilities: z.array(VulnerabilitySchema).default([]),
  notMapped: z.array(z.object({ name: text(120), reason: text(200) }).strict()).max(30).optional(),
  securityChecked: isoDate.optional(),
  words: z.array(z.object({ word: text(40), means: text(200) }).strict()).max(40).optional(),
  stories: z.array(z.object({
    id: kebab, name: text(48), steps: z.array(z.object({ at: kebab, say: text(140) }).strict()).min(3).max(10),
  }).strict()).max(4).optional(),
}).strict() as unknown as z.ZodType<FlowDocument>;
