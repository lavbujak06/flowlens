import { useCallback, useState } from "react";

/** A value kept in this browser only. Storage can be blocked, so every access is guarded. */
export function useStored<T>(key: string, empty: T) {
  const [value, setValue] = useState<T>(() => {
    try { return (JSON.parse(localStorage.getItem(key) ?? "null") as T | null) ?? empty; } catch { return empty; }
  });
  const save = useCallback((next: T) => {
    setValue(next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* private mode: keep in memory */ }
  }, [key]);
  return [value, save] as const;
}
