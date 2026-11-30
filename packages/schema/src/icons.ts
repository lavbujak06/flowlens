/** Fixed icon registry. The viewer ships exactly one SVG per key. */
export const ICONS = [
  "user", "screen", "api", "service", "ai-model", "database",
  "storage", "auth", "external-api", "file-module", "decision",
  "webhook", "queue", "job", "config",
] as const;
export type IconType = (typeof ICONS)[number];
