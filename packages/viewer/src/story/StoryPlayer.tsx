import { useEffect, useRef, useState, type RefObject } from "react";
import type { FlowDocument, Story } from "@flowlens/schema";
import { Mark } from "../icons";
import type { LensMap } from "../map/lensMap";
import { count } from "../map/text";

/** How long the dot takes to the next part, and how long a sentence stays. */
const WALK = 1100, readingTime = (text: string) => 1500 + text.length * 45;

/** Stories that can be followed along the arrows. A map with a broken one still opens. */
export function playable(doc: FlowDocument): Story[] {
  const top = new Set(doc.children.map((n) => n.id));
  return (doc.stories ?? []).filter(({ steps }) => steps.every(({ at }, i) => {
    const been = steps.slice(0, i).map((s) => s.at);
    return top.has(at) && (!i || doc.edges.some((e) => (e.from === at && been.includes(e.to)) || (e.to === at && been.includes(e.from))));
  }));
}

export function StoryMenu({ stories, onPlay }: { stories: Story[]; onPlay: (s: Story) => void }) {
  const [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    box.current?.querySelector<HTMLElement>(".menu button")?.focus({ preventScroll: true });
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setOpen(false); box.current?.querySelector<HTMLElement>(".tell-open")?.focus(); } };
    addEventListener("pointerdown", away, true);
    addEventListener("keydown", key, true);
    return () => { removeEventListener("pointerdown", away, true); removeEventListener("keydown", key, true); };
  }, [open]);
  return (
    <div className="tell" ref={box}>
      {open && <div className="menu">{stories.map((s) => <button key={s.id} onClick={() => onPlay(s)}><span>{s.name}</span><em>{count(s.steps.length, "stop")}</em></button>)}</div>}
      <button className="tell-open" aria-expanded={stories.length > 1 ? open : undefined} onClick={() => (stories.length > 1 ? setOpen(!open) : onPlay(stories[0]!))}><Mark name="play" />Play a story</button>
    </div>
  );
}

/** One dot, one sentence at a time. */
export function StoryPlayer({ story, map, nameOf, onClose }: { story: Story; map: RefObject<LensMap | null>; nameOf: (id: string) => string; onClose: () => void }) {
  const { steps } = story, last = steps.length - 1;
  const [at, setAt] = useState(0), [playing, setPlaying] = useState(true), next = useRef(0), box = useRef<HTMLElement>(null);

  /** Only the newest move may continue the story. */
  const run = useRef(0);
  const go = async (i: number, walk: boolean) => {
    const mine = ++run.current;
    clearTimeout(next.current);
    setAt(i);
    await map.current?.tell(steps.map((s) => s.at), i, walk ? WALK : 0);
    return mine === run.current;
  };
  const playFrom = async (i: number, walk: boolean) => {
    if (!(await go(i, walk))) return;
    if (i === last) setPlaying(false);
    else next.current = window.setTimeout(() => void playFrom(i + 1, true), readingTime(steps[i]!.say));
  };
  useEffect(() => {
    void playFrom(0, false);
    box.current?.querySelector<HTMLElement>("[data-play]")?.focus({ preventScroll: true });
    return () => { run.current++; clearTimeout(next.current); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- starts once, and is remounted for another story

  const step = (by: 1 | -1) => { setPlaying(false); void go(at + by, by > 0); };
  const toggle = () => {
    if (playing) { setPlaying(false); run.current++; clearTimeout(next.current); return; }
    setPlaying(true);
    if (at === last) void playFrom(0, false); else void playFrom(at + 1, true);
  };
  return (
    <section className="tale" aria-label={`Story: ${story.name}`} ref={box}>
      <header><span>{story.name}</span><button onClick={onClose} aria-label="Close the story"><Mark name="close" /></button></header>
      <div className="line-now" role="status"><b>{nameOf(steps[at]!.at)}</b><p>{steps[at]!.say}</p></div>
      <footer>
        <div className="bar" role="img" aria-label={`Stop ${at + 1} of ${steps.length}`}>{steps.map((_, i) => <i key={i} data-on={i <= at || undefined} />)}</div>
        <button onClick={() => step(-1)} disabled={at === 0} aria-label="Previous stop"><Mark name="back" /></button>
        <button onClick={toggle} data-play aria-label={playing ? "Pause" : at === last ? "Play again" : "Play"}><Mark name={playing ? "pause" : at === last ? "again" : "play"} /></button>
        <button onClick={() => step(1)} disabled={at === last} aria-label="Next stop"><Mark name="next" /></button>
      </footer>
    </section>
  );
}
