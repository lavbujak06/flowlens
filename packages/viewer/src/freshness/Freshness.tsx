import { useEffect, useRef, useState } from "react";
import type { FlowDocument } from "@flowlens/schema";
import { Mark } from "../icons";
import { FileList } from "../inspector/Fold";
import { copyText } from "../inspector/question";
import { count } from "../map/text";

/** What `flowlens status` says, from the command that serves this page. */
export interface Status {
  parts: { id: string; label: string }[];
  newFiles: string[];
  findings: string[];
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

/** One quiet line beside the project's name. It opens a list when something is behind the code. */
export function Freshness({ status, onShow }: { status: Status; onShow: (id: string) => void }) {
  const { parts, newFiles } = status, [open, setOpen] = useState(false), [copied, setCopied] = useState(false), box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    setCopied(false);
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setOpen(false); } };
    addEventListener("pointerdown", away, true);
    addEventListener("keydown", key, true);
    return () => { removeEventListener("pointerdown", away, true); removeEventListener("keydown", key, true); };
  }, [open]);

  if (!parts.length && !newFiles.length) return <div className="fresh"><span><Mark name="tick" size={16} />Up to date</span></div>;
  const line = parts.length ? `${count(parts.length, "part")} out of date` : `${count(newFiles.length, "new file")} not on the map`;
  return (
    <div className="fresh" ref={box}>
      <button aria-expanded={open} onClick={() => setOpen(!open)}><i />{line}<Mark name="down" size={16} /></button>
      {open && (
        <div className="card" role="dialog" aria-label={line}>
          <h2>{line}</h2>
          <p>{parts.length ? "The code of these parts changed after they were written, so they may be wrong." : "The parts on the map still match their code."}</p>
          {parts.length > 0 && <ul>{parts.map((p) => <li key={p.id}><button onClick={() => { setOpen(false); onShow(p.id); }}><span>{p.label}</span><Mark name="next" size={16} /></button></li>)}</ul>}
          {newFiles.length > 0 && <><h3>New files that no part covers</h3><FileList files={newFiles.slice(0, 8)} />{newFiles.length > 8 && <p>and {newFiles.length - 8} more</p>}</>}
          <div className="actions">
            <button className="secondary" onClick={async () => setCopied(await copyText(REQUEST))}><Mark name={copied ? "tick" : "copy"} />{copied ? "Copied. Paste it into Claude Code" : `Copy ${REQUEST}`}</button>
          </div>
        </div>
      )}
    </div>
  );
}
