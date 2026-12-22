import type { Vulnerability, Severity } from "@flowlens/schema";
import { CONFIDENCE } from "./confidence";

const ORDER: Severity[] = ["critical", "high", "medium", "low"];
const COLOR: Record<Severity, string> = {
  critical: "#ff3b5c", high: "var(--danger)", medium: "#ffc233", low: "var(--neon)",
};

const SECTIONS = [
  ["whatIsWrong", "What is wrong"],
  ["whyDangerous", "Why it is dangerous"],
  ["howToFix", "How to fix it"],
] as const;

export function VulnerabilitiesTab({ vulns, nodeLabel, onShow }: {
  vulns: Vulnerability[]; nodeLabel: (id: string) => string; onShow: (v: Vulnerability) => void;
}) {
  if (vulns.length === 0)
    return (
      <div className="p-10 text-center">
        <div className="neon-text text-lg font-semibold">No real issues found in this map</div>
        <p className="mx-auto mt-2 max-w-md text-sm text-[var(--ink-muted)]">
          Only problems that could actually be exploited are listed here, so an empty list is a good sign. It does not mean the rest of the code was checked.
        </p>
      </div>
    );

  const sorted = [...vulns].sort((a, b) => ORDER.indexOf(a.severity) - ORDER.indexOf(b.severity));
  return (
    <div className="mx-auto max-w-3xl space-y-4 p-6">
      {sorted.map((v) => (
        <article key={v.id} className="glass rounded-xl p-5" style={{ borderColor: COLOR[v.severity] }}>
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <span className="label-caps rounded border px-2 py-0.5" style={{ color: COLOR[v.severity], borderColor: COLOR[v.severity] }}>{v.severity}</span>
            <span className="label-caps rounded border px-2 py-0.5" title={CONFIDENCE[v.confidence].hint} style={{ color: CONFIDENCE[v.confidence].color, borderColor: CONFIDENCE[v.confidence].color }}>{CONFIDENCE[v.confidence].label}</span>
            <h2 className="min-w-0 flex-1 text-base font-semibold tracking-wide text-[var(--ink)]">{v.title}</h2>
          </div>
          <div className="space-y-3">
            {SECTIONS.map(([key, title]) => (
              <section key={key}>
                <h3 className="label-caps mb-1" style={{ color: key === "howToFix" ? "var(--neon)" : COLOR[v.severity] }}>{title}</h3>
                <p className="text-sm leading-relaxed text-[var(--ink)]">{v[key]}</p>
              </section>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-[var(--neon-faint)] pt-3">
            <button onClick={() => onShow(v)} className="btn-neon rounded-lg px-3 py-1.5 text-xs uppercase tracking-widest">
              Show on diagram: {nodeLabel(v.nodeId)}
            </button>
            {v.files.map((f) => <code key={f} className="break-all rounded border border-[var(--neon-faint)] bg-black/40 px-1.5 py-0.5 text-xs text-[var(--neon)]">{f}</code>)}
          </div>
        </article>
      ))}
    </div>
  );
}
