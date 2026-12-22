import type { FlowNode, Vulnerability } from "@flowlens/schema";
import { Icon } from "../icons";
import { canDrill } from "../scope";
import { CONFIDENCE } from "../vulns/confidence";

const KIND_LABEL: Record<FlowNode["kind"], string> = {
  actor: "Outside the code", system: "System", feature: "Feature", step: "Step", module: "File",
};

const FIELDS = [
  ["summary", "What it does"],
  ["dataIn", "What comes in"],
  ["rule", "The rule or handoff"],
  ["dataOut", "What comes out"],
  ["onFailure", "If it fails"],
] as const;

export function Inspector({ node, findings, findingsInside, onShowFindings, onClose, onDrill }: {
  node: FlowNode; findings: Vulnerability[]; findingsInside: number; onShowFindings: () => void; onClose: () => void; onDrill: () => void;
}) {
  return (
    <aside aria-label={`About ${node.label}`} className="glass flex h-full w-[340px] shrink-0 flex-col border-y-0 border-r-0">
      <div className="flex items-start gap-3 border-b border-[var(--neon-faint)] p-4">
        <div className="neon-text mt-0.5"><Icon name={node.icon} className="h-7 w-7" /></div>
        <div className="min-w-0 flex-1">
          <h2 className="break-words text-base font-semibold tracking-wide text-[var(--ink)]">{node.label}</h2>
          <div className="label-caps">{KIND_LABEL[node.kind]}</div>
        </div>
        <button onClick={onClose} aria-label="Close" className="rounded p-1 text-[var(--ink-muted)] hover:bg-[var(--neon-faint)] hover:text-[var(--neon)]">✕</button>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        {FIELDS.map(([key, title]) => (
          <section key={key}>
            <h3 className="label-caps mb-1" style={{ color: key === "onFailure" ? "var(--danger)" : "var(--neon)" }}>{title}</h3>
            <p className="text-sm leading-relaxed text-[var(--ink)]">{node.inspector[key]}</p>
          </section>
        ))}
        {(findings.length > 0 || findingsInside > 0) && (
          <section aria-label="Security findings">
            <h3 className="label-caps mb-1" style={{ color: "var(--danger)" }}>Security findings</h3>
            <ul className="space-y-1 text-sm leading-relaxed text-[var(--ink)]">
              {findings.map((v) => (
                <li key={v.id}>{v.title} <span style={{ color: CONFIDENCE[v.confidence].color }}>({CONFIDENCE[v.confidence].label})</span></li>
              ))}
              {findingsInside > 0 && <li>{findingsInside} {findings.length ? "more " : ""}inside this part</li>}
            </ul>
            <button onClick={onShowFindings} className="btn-neon mt-2 rounded-lg px-3 py-1.5 text-xs uppercase tracking-widest">See details</button>
          </section>
        )}
        {node.kind === "module" && (
          <section>
            <h3 className="label-caps mb-1" style={{ color: "var(--neon)" }}>Where to find it</h3>
            <ul className="space-y-1">
              {node.files.map((f) => <li key={f}><code className="break-all rounded border border-[var(--neon-faint)] bg-black/40 px-1.5 py-0.5 text-xs text-[var(--neon)]">{f}</code></li>)}
            </ul>
            <p className="mt-2 text-xs text-[var(--ink-muted)]">Open it in your editor to read the code.</p>
          </section>
        )}
      </div>

      {canDrill(node) && (
        <div className="border-t border-[var(--neon-faint)] p-4">
          <button onClick={onDrill} className="btn-neon w-full rounded-lg px-3 py-2 text-sm font-medium uppercase tracking-widest">
            Zoom in to see inside
          </button>
        </div>
      )}
    </aside>
  );
}
