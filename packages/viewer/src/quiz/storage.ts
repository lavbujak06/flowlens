import { useCallback, useState } from "react";

export type Answers = Record<string, string>;

/** Quiz answers stay in this browser only. Storage can be blocked, so every access is guarded. */
export function useStoredAnswers(storageKey: string) {
  const [answers, setAnswers] = useState<Answers>(() => {
    try { return JSON.parse(localStorage.getItem(storageKey) ?? "{}") as Answers; } catch { return {}; }
  });
  const save = useCallback((next: Answers) => {
    setAnswers(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* private mode: keep in memory */ }
  }, [storageKey]);
  return [answers, save] as const;
}
