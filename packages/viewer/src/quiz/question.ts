import type { QuizQuestion, QuizOption } from "@flowlens/schema";

/** Small, stable string hash (FNV-1a). Not for security, only for keys and ordering. */
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

/**
 * Identifies a question by what it says, so a saved answer never lands on a different question
 * when the map is remade. An unchanged question keeps its answer.
 */
export function questionKey(q: QuizQuestion): string {
  const text = [q.prompt, q.answerId, ...q.options.map((o) => `${o.id}=${o.text}`).sort()].join("\n");
  return `${q.id}:${hash(text).toString(36)}`;
}

/** Options in a mixed order that stays the same each time the question is shown. */
export function shuffledOptions(q: QuizQuestion): QuizOption[] {
  const rank = new Map(q.options.map((o) => [o.id, hash(`${q.prompt}\n${o.text}\n${o.id}`)]));
  return [...q.options].sort((a, b) => rank.get(a.id)! - rank.get(b.id)!);
}
