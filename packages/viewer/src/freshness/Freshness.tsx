import { useEffect, useRef, useState, type ReactNode } from "react";
import type { FlowDocument } from "@flowlens/schema";
import { Plain } from "../words/Plain";
import { Mark } from "../icons";
import { FileList } from "../inspector/Fold";
import { copyText } from "../inspector/question";
import { count } from "../map/text";

/** What `flowlens status` says, from the command that serves this page. */
export interface Status {
  parts: { id: string; label: string }[];
  newFiles: string[];
  findings: string[];
  /** What the last update did to the map. Null when it has not been updated since it was made. */
  last: Changes | null;
}

export interface ChangedPart { id: string; label: string; what: "new" | "changed" | "removed"; texts: { field: string; before: string; after: string }[] }
export interface Changes {
  date: string;
  say?: string;
  parts: ChangedPart[];
  arrows: { what: "new" | "removed"; text: string }[];
  questions: string[];
}

/** How often to look while the page is in view. The check is quick and uses no AI. */
const EVERY = 10_000;

/** Null for a map that is not saved in a project: then there is no way to tell. */
export function useStatus(doc: FlowDocument): Status | null {
  const [status, setStatus] = useState<Status | null>(null);
  useEffect(() => {
    let over = false;
    const look = async () => {
      if (document.hidden) return;
      try {
        const res = await fetch("/status.json", { cache: "no-store" }), next = (await res.json()) as Status | null;
        if (!over) setStatus((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : next));
      } catch { /* the command was stopped: keep what we know */ }
    };
    void look();
    const timer = setInterval(look, EVERY);
    addEventListener("focus", look);
    document.addEventListener("visibilitychange", look);
    return () => { over = true; clearInterval(timer); removeEventListener("focus", look); document.removeEventListener("visibilitychange", look); };
  }, [doc]);
  return status;
}

const REQUEST = "/flowlens:update";

/** One quiet line beside the project's name. It opens a list when something is behind the code, or when an update changed the map. */
export function Freshness({ status, onShow, onQuiz }: {
  status: Status; onShow: (id: string) => void;
  /** Left out when there is nothing to ask about the last change. */
  onQuiz?: () => void;
}) {
  const { parts, newFiles, last } = status, [open, setOpen] = useState(false), [copied, setCopied] = useState(false), box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    setCopied(false);
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setOpen(false); } };
    addEventListener("pointerdown", away, true);
    addEventListener("keydown", key, true);
    return () => { removeEventListener("pointerdown", away, true); removeEventListener("keydown", key, true); };
  }, [open]);

  const behind = parts.length > 0 || newFiles.length > 0;
  if (!behind && !last) return <div className="fresh"><span><Mark name="tick" size={16} />Up to date</span></div>;
  const line = parts.length ? `${count(parts.length, "part")} out of date` : newFiles.length ? `${count(newFiles.length, "new file")} not on the map` : "Up to date";
  const show = (id: string) => { setOpen(false); onShow(id); };
  return (
    <div className="fresh" ref={box}>
      <button aria-expanded={open} onClick={() => setOpen(!open)}>{behind ? <i /> : <Mark name="tick" size={16} />}{line}{!behind && <span>What changed</span>}<Mark name="down" size={16} /></button>
      {open && (
        <div className="card" role="dialog" aria-label={behind ? line : "What changed"}>
          {behind && (
            <>
              <h2>{line}</h2>
              <p>{parts.length ? "The code of these parts changed after they were written, so they may be wrong." : "The parts on the map still match their code."}</p>
              {parts.length > 0 && <ul>{parts.map((p) => <Row key={p.id} onClick={() => show(p.id)}>{p.label}</Row>)}</ul>}
              {newFiles.length > 0 && <><h3>New files that no part covers</h3><FileList files={newFiles.slice(0, 8)} />{newFiles.length > 8 && <p>and {newFiles.length - 8} more</p>}</>}
              <div className="actions">
                <button className="secondary" onClick={async () => setCopied(await copyText(REQUEST))}><Mark name={copied ? "tick" : "copy"} />{copied ? "Copied. Paste it into Claude Code" : `Copy ${REQUEST}`}</button>
              </div>
            </>
          )}
          {last && <LastChange last={last} title={!behind} onShow={show} onQuiz={onQuiz && (() => { setOpen(false); onQuiz(); })} />}
        </div>
      )}
    </div>
  );
}

const Row = ({ side, onClick, children }: { side?: string; onClick: () => void; children: ReactNode }) =>
  <li><button onClick={onClick}><span>{children}</span>{side && <em>{side}</em>}<Mark name="next" size={16} /></button></li>;

const WHAT = { new: "New", changed: "Changed", removed: "Removed" };

export const dayOf = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "long" });

/** The answer to "what did my last prompt change?". */
function LastChange({ last, title, onShow, onQuiz }: { last: Changes; title: boolean; onShow: (id: string) => void; onQuiz?: () => void }) {
  const gone = last.parts.filter((p) => p.what === "removed");
  return (
    <section className="last" aria-label="What changed last">
      {title ? <h2>What changed</h2> : <h3>What changed last</h3>}
      {last.say && <Plain>{last.say}</Plain>}
      {last.parts.length > gone.length && <ul>{last.parts.filter((p) => p.what !== "removed").map((p) => <Row key={p.id} side={WHAT[p.what]} onClick={() => onShow(p.id)}>{p.label}</Row>)}</ul>}
      {(gone.length > 0 || last.arrows.length > 0) && (
        <ul className="plain-list">
          {gone.map((p) => <li key={p.id}><b>Removed</b> {p.label}</li>)}
          {last.arrows.map((a, i) => <li key={i}><b>{WHAT[a.what]} arrow</b> {a.text}</li>)}
        </ul>
      )}
      <p className="when">Updated on {dayOf(last.date)}</p>
      {onQuiz && <div className="actions"><button className="primary" onClick={onQuiz}>Quiz me on this</button></div>}
    </section>
  );
}
