import { useEffect, useRef, useState } from "react";
import type { FlowEdge, FlowNode, Vulnerability } from "@flowlens/schema";
import { Mark } from "../icons";
import { count } from "../map/text";
import { canDrill } from "../scope";
import { CONFIDENCE } from "../vulns/confidence";
import { FileList, Fold } from "./Fold";
import { copyText, questionFor } from "./question";
import { Plain } from "../words/Plain";
import type { ChangedPart } from "../freshness/Freshness";

const KIND_LABEL: Record<FlowNode["kind"], string> = {
  actor: "Outside the code", system: "System", feature: "Feature", step: "Step", module: "File",
};

const FIELD: Record<string, string> = {
  label: "Name", summary: "What it does", dataIn: "What comes in", rule: "How it decides", dataOut: "What comes out", onFailure: "If it fails", files: "Files",
};

export function Inspector({ node, siblings, edges, findings, findingsInside, old, change, onShowFindings, onClose, onDrill }: {
  node: FlowNode; siblings: FlowNode[]; edges: FlowEdge[]; findings: Vulnerability[]; findingsInside: number;
  /** The code of this part changed after the map was made. */
  old: boolean;
  /** What the last update rewrote in this part. */
  change?: ChangedPart;
  onShowFindings: (id?: string) => void; onClose: () => void;
  /** Left out when you are already inside this part. */
  onDrill?: () => void;
}) {
  const inside = node.kind !== "module" && node.kind !== "actor" ? node.children ?? [] : [];
  /** Who is on the other end of the lines, shown quietly beside the row. */
  const others = (way: "from" | "to") => {
    const ids = new Set(edges.filter((e) => e[way === "from" ? "to" : "from"] === node.id).map((e) => e[way]));
    const names = siblings.filter((n) => ids.has(n.id)).map((n) => n.label);
    return names.length ? `${way} ${names.length > 1 ? count(names.length, "part") : names[0]}` : undefined;
  };
  const files = node.kind === "actor" ? [] : node.files ?? [];
  const { summary, dataIn, rule, dataOut, onFailure } = node.inspector;

  return (
    <aside className="card" aria-label={`About ${node.label}`}>
      <header>
        <div>
          <h2>{node.label}</h2>
          <p>{KIND_LABEL[node.kind]}{inside.length ? `, ${count(inside.length, "part")} inside` : ""}</p>
        </div>
        <button className="close" onClick={onClose} aria-label="Close"><Mark name="close" /></button>
      </header>
      {old && <p className="old-note"><i />The code changed after this was written.</p>}
      <Plain className="summary">{summary}</Plain>
      <div className="folds">
        {change && change.texts.length > 0 && (
          <Fold group="about" title="What changed" side={count(change.texts.length, "change")}>
            {change.texts.map((t) => <dl key={t.field} className="was"><dt>{FIELD[t.field] ?? t.field}</dt><dd><span>Before</span>{t.before || "Nothing"}</dd><dd><span>Now</span>{t.after || "Nothing"}</dd></dl>)}
          </Fold>
        )}
        <Fold group="about" title="What comes in" side={others("from")}><Plain>{dataIn}</Plain></Fold>
        <Fold group="about" title="How it decides"><Plain>{rule}</Plain></Fold>
        <Fold group="about" title="What comes out" side={others("to")}><Plain>{dataOut}</Plain></Fold>
        <Fold group="about" title="If it fails"><Plain>{onFailure}</Plain></Fold>
        {files.length > 0 && <Fold group="about" title="Where to find it" side={count(files.length, "file")}><FileList files={files} /></Fold>}
      </div>
      {(findings.length > 0 || findingsInside > 0) && (
        <section aria-label="Security findings">
          {findings.map((v) => (
            <button key={v.id} className="finding" onClick={() => onShowFindings(v.id)}>
              <i /><span>{v.title} <em>({CONFIDENCE[v.confidence].label})</em></span><Mark name="next" size={16} />
            </button>
          ))}
          {findingsInside > 0 && (
            <button className="finding" onClick={() => onShowFindings()}>
              <i /><span>{count(findingsInside, "security finding")} {findings.length ? "deeper " : ""}inside this part</span><Mark name="next" size={16} />
            </button>
          )}
        </section>
      )}
      <Ask node={node}>{onDrill && canDrill(node) && <button className="primary" onClick={onDrill}>Go inside</button>}</Ask>
    </aside>
  );
}

/** Copies a ready question, and shows it so the reader knows what they are pasting. */
function Ask({ node, children }: { node: FlowNode; children: React.ReactNode }) {
  const [asked, setAsked] = useState<{ copied: boolean } | null>(null), out = useRef<HTMLDivElement>(null);
  const question = questionFor(node);
  useEffect(() => { if (asked) out.current?.scrollIntoView({ block: "nearest" }); }, [asked]);
  return (
    <>
      <div className="actions">
        {children}
        <button className="secondary" onClick={async () => setAsked({ copied: await copyText(question) })}>
          <Mark name={asked?.copied ? "tick" : "copy"} />{asked?.copied ? "Copied" : "Ask Claude about this"}
        </button>
      </div>
      <div className="asked" role="status" ref={out}>
        {asked && <><p>{asked.copied ? "Paste this into Claude Code:" : "Select this and copy it into Claude Code:"}</p><blockquote>{question}</blockquote></>}
      </div>
    </>
  );
}
