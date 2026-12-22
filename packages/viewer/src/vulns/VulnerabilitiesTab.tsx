import { useEffect } from "react";
import type { Vulnerability, Severity } from "@flowlens/schema";
import { FileList, Fold } from "../inspector/Fold";
import { count } from "../map/text";
import { CONFIDENCE } from "./confidence";

const ORDER: Severity[] = ["critical", "high", "medium", "low"];
const NAME: Record<Severity, string> = { critical: "Critical", high: "High", medium: "Medium", low: "Low" };

export function VulnerabilitiesTab({ vulns, old, focusId, nodeLabel, onShow }: {
  /** `old` has the ids of findings whose code has changed since. */
  vulns: Vulnerability[]; old: Set<string>; focusId: string | null; nodeLabel: (id: string) => string; onShow: (v: Vulnerability) => void;
}) {
  useEffect(() => { if (focusId) document.getElementById(`finding-${focusId}`)?.scrollIntoView({ block: "center" }); }, [focusId]);

  if (vulns.length === 0)
    return (
      <div className="page">
        <h1>No real issues found</h1>
        <p className="lead">Only problems that could actually be exploited are listed here, so an empty list is a good sign. It does not mean the rest of the code was checked.</p>
      </div>
    );

  const sorted = [...vulns].sort((a, b) => ORDER.indexOf(a.severity) - ORDER.indexOf(b.severity));
  const sure = vulns.filter((v) => v.confidence === "high").length, unsure = vulns.length - sure;
  return (
    <div className="page">
      <h1>Security findings</h1>
      <p className="lead">
        {count(vulns.length, "problem")} that someone could use against this project. {[sure && `${sure} confirmed`, unsure && `${unsure} still ${unsure === 1 ? "needs" : "need"} checking`].filter(Boolean).join(", ")}.
      </p>
      {sorted.map((v) => (
        <article key={v.id} id={`finding-${v.id}`} className="card" data-severity={v.severity}>
          <p className="severity"><i />{NAME[v.severity]} severity<span>{CONFIDENCE[v.confidence].label}</span></p>
          <h2>{v.title}</h2>
          {old.has(v.id) && <p className="old-note"><i />The code changed after this was found, so it may be fixed. Ask Claude to check it again.</p>}
          <p className="summary">{v.whatIsWrong}</p>
          <div className="folds">
            <Fold group={v.id} title="Why it is dangerous"><p>{v.whyDangerous}</p></Fold>
            <Fold group={v.id} title="How to fix it"><p>{v.howToFix}</p></Fold>
            <Fold group={v.id} title="How sure this is" side={CONFIDENCE[v.confidence].label}><p>{CONFIDENCE[v.confidence].hint}</p></Fold>
            {v.files.length > 0 && <Fold group={v.id} title="Where to find it" side={count(v.files.length, "file")}><FileList files={v.files} /></Fold>}
          </div>
          <div className="actions"><button className="primary" onClick={() => onShow(v)}>Show on the map</button><span className="where-note">in {nodeLabel(v.nodeId)}</span></div>
        </article>
      ))}
    </div>
  );
}
