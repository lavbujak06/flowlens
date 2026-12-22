import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { wordFinder, type Word } from "@flowlens/schema";

interface Dictionary { finder: RegExp; means: Map<string, Word> }
const Words = createContext<Dictionary | null>(null);

export function WordsProvider({ words, children }: { words: Word[] | undefined; children: ReactNode }) {
  const value = useMemo(() => {
    const finder = wordFinder((words ?? []).map((w) => w.word));
    return finder && { finder, means: new Map(words!.map((w) => [w.word.toLowerCase(), w])) };
  }, [words]);
  return <Words.Provider value={value}>{children}</Words.Provider>;
}

/** A paragraph in which hard words can be clicked to read what they mean. */
export function Plain({ children: text, className }: { children: string; className?: string }) {
  const words = useContext(Words), [open, setOpen] = useState<Word | null>(null);
  if (!words) return <p className={className}>{text}</p>;

  const pieces: ReactNode[] = [], seen = new Set<Word>();
  let from = 0;
  for (const hit of text.matchAll(words.finder)) {
    const word = words.means.get(hit[1]!.toLowerCase());
    // Once per paragraph is enough.
    if (!word || seen.has(word)) continue;
    seen.add(word);
    pieces.push(text.slice(from, hit.index), <button key={hit.index} className="word" aria-expanded={open === word} onClick={() => setOpen(open === word ? null : word)}>{hit[0]}</button>);
    from = hit.index + hit[0].length;
  }
  return (
    <>
      <p className={className}>{pieces}{text.slice(from)}</p>
      <div className="meaning" aria-live="polite">{open && <p><b>{open.word}</b> {open.means}</p>}</div>
    </>
  );
}
