import { useEffect, useState } from "react";
import type { Vulnerability, Severity } from "@flowlens/schema";
import { FileList, Fold } from "../inspector/Fold";
import { count } from "../map/text";
import { CONFIDENCE } from "./confidence";
import { dayOf } from "../freshness/Freshness";
import { Mark } from "../icons";
import { copyText } from "../inspector/question";
import { Plain } from "../words/Plain";

const CHECK = "/flowlens:security";

const ORDER: Severity[] = ["critical", "high", "medium", "low"];
const NAME: Record<Severity, string> = { critical: "Critical", high: "High", medium: "Medium", low: "Low" };

export function VulnerabilitiesTab({ vulns, old, checked, focusId, nodeLabel, onShow }: {
  /** `old` has the ids of findings whose code has changed since. */
  vulns: Vulnerability[]; old: Set<string>;
  /** The date of the last security check, if there has been one. */
  checked?: string; focusId: string | null; nodeLabel: (id: string) => string; onShow: (v: Vulnerability) => void;
}) {
  useEffect(() => { if (focusId) document.getElementById(`finding-${focusId}`)?.scrollIntoView({ block: "center" }); }, [focusId]);

  const [copied, setCopied] = useState(false);

  if (vulns.length === 0 && !checked)
    return (
      <div className="page">
        <h1>Security has not been checked</h1>
        <p className="lead">The map shows how the project works. Looking for ways to break into it is a separate job that uses more of your Claude usage, so it only runs when you ask.</p>
        <button className="primary" onClick={async () => setCopied(await copyText(CHECK))}><Mark name={copied ? "tick" : "copy"} />{copied ? "Copied. Paste it into Claude Code" : `Copy ${CHECK}`}</button>
      </div>
    );
  if (vulns.length === 0)
    return (
      <div className="page">
        <h1>No real issues found</h1>
        <p className="lead">Only problems that could actually be exploited are listed here, so an empty list is a good sign. It is not a full audit. Last checked on {dayOf(checked!)}.</p>
      </div>
    );

  const sorted = [...vulns].sort((a, b) => ORDER.indexOf(a.severity) - ORDER.indexOf(b.severity));
  const sure = vulns.filter((v) => v.confidence === "high").length, unsure = vulns.length - sure;
  return (
    <div className="page">
      <h1>Security findings</h1>
      <p className="lead">
        {count(vulns.length, "problem")} that someone could use against this project. {[sure && `${sure} confirmed`, unsure && `${unsure} still ${unsure === 1 ? "needs" : "need"} checking`].filter(Boolean).join(", ")}.{checked && ` Last checked on ${dayOf(checked)}.`}
      </p>
      {sorted.map((v) => (
        <article key={v.id} id={`finding-${v.id}`} className="card" data-severity={v.severity}>
          <p className="severity"><i />{NAME[v.severity]} severity<span>{CONFIDENCE[v.confidence].label}</span></p>
          <h2>{v.title}</h2>
          {old.has(v.id) && <p className="old-note"><i />The code changed after this was found, so it may be fixed. Ask Claude to check it again.</p>}
          <Plain className="summary">{v.whatIsWrong}</Plain>
          <div className="folds">
            <Fold group={v.id} title="Why it is dangerous"><Plain>{v.whyDangerous}</Plain></Fold>
            <Fold group={v.id} title="How to fix it"><Plain>{v.howToFix}</Plain></Fold>
            <Fold group={v.id} title="How sure this is" side={CONFIDENCE[v.confidence].label}><p>{CONFIDENCE[v.confidence].hint}</p></Fold>
            {v.files.length > 0 && <Fold group={v.id} title="Where to find it" side={count(v.files.length, "file")}><FileList files={v.files} /></Fold>}
          </div>
          <div className="actions"><button className="primary" onClick={() => onShow(v)}>Show on the map</button><span className="where-note">in {nodeLabel(v.nodeId)}</span></div>
        </article>
      ))}
    </div>
  );
}
