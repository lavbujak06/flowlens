import type { IconType } from "./icons.js";

export const SCHEMA_VERSION = "1.0" as const;

/** system/feature/step may have children. actor (people, outside services)
 *  and module (the file floor) never do. */
export type NodeKind = "actor" | "system" | "feature" | "step" | "module";

/** The plain-English inspector drawer. Every field is 1-3 sentences, no code. */
export interface Inspector {
  summary: string;
  dataIn: string;
  rule: string;
  dataOut: string;
  onFailure: string;
}

export interface QuizOption { id: string; text: string }

export interface QuizQuestion {
  id: string;
  prompt: string;
  options: QuizOption[];
  answerId: string;
  explanation: string;
  focusNodeIds: string[];
}

export interface FlowEdge {
  id: string;
  from: string;
  to: string;
  label: string;
  order?: number;
  condition?: string;
  style?: "sync" | "async";
}

/** One zoom level: what you see after drilling into something. */
export interface Scope {
  children: FlowNode[];
  edges: FlowEdge[];
  quiz: QuizQuestion[];
}

interface FlowNodeBase {
  id: string;
  label: string;
  icon: IconType;
  inspector: Inspector;
}

export interface BranchNode extends FlowNodeBase, Partial<Scope> {
  kind: "system" | "feature" | "step";
  /** Only for a part with nothing inside: the files it stands for. */
  files?: string[];
}
export interface ModuleNode extends FlowNodeBase {
  kind: "module";
  files: string[];
}
export interface ActorNode extends FlowNodeBase {
  kind: "actor";
}
export type FlowNode = BranchNode | ModuleNode | ActorNode;

export type Severity = "low" | "medium" | "high" | "critical";
export type VulnCategory =
  | "auth" | "access-control" | "injection" | "secrets" | "xss"
  | "data-exposure" | "crypto" | "config" | "dependency" | "business-logic";

export interface Vulnerability {
  id: string;
  nodeId: string;
  title: string;
  category: VulnCategory;
  severity: Severity;
  confidence: "medium" | "high";
  whatIsWrong: string;
  whyDangerous: string;
  howToFix: string;
  files: string[];
}

/** A folder, app or package the agent did not map, and why. Shown to the reader so a gap is never silent. */
export interface NotMapped { name: string; reason: string }

export interface FlowDocument extends Scope {
  $schema?: string;
  schemaVersion: typeof SCHEMA_VERSION;
  title: string;
  question: string;
  scope: "project" | "feature";
  generatedAt: string;
  project: { name: string; stack: string[] };
  vulnerabilities: Vulnerability[];
  notMapped?: NotMapped[];
}
