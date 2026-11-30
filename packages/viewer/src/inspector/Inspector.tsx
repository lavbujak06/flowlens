import type { FlowNode } from "@flowlens/schema";
import { Icon } from "../icons";
import { canDrill } from "../scope";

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

export function Inspector({ node, onClose, onDrill }: { node: FlowNode; onClose: () => void; onDrill: () => void }) {
  return (
    <aside aria-label={`About ${node.label}`} className="flex h-full w-[340px] shrink-0 flex-col border-l border-slate-200 bg-white">
      <div className="flex items-start gap-3 border-b border-slate-100 p-4">
        <div className="mt-0.5 text-slate-600"><Icon name={node.icon} className="h-7 w-7" /></div>
        <div className="min-w-0 flex-1">
          <h2 className="break-words text-base font-semibold">{node.label}</h2>
          <div className="text-[11px] uppercase tracking-wide text-slate-400">{KIND_LABEL[node.kind]}</div>
        </div>
        <button onClick={onClose} aria-label="Close" className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700">✕</button>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        {FIELDS.map(([key, title]) => (
          <section key={key}>
            <h3 className={`mb-1 text-xs font-semibold uppercase tracking-wide ${key === "onFailure" ? "text-amber-700" : "text-slate-500"}`}>{title}</h3>
            <p className="text-sm leading-relaxed text-slate-800">{node.inspector[key]}</p>
          </section>
        ))}
        {node.kind === "module" && (
          <section>
            <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Where to find it</h3>
            <ul className="space-y-1">
              {node.files.map((f) => <li key={f}><code className="break-all rounded bg-slate-100 px-1.5 py-0.5 text-xs">{f}</code></li>)}
            </ul>
            <p className="mt-2 text-xs text-slate-400">Open it in your editor to read the code.</p>
          </section>
        )}
      </div>

      {canDrill(node) && (
        <div className="border-t border-slate-100 p-4">
          <button onClick={onDrill} className="w-full rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-700">
            Zoom in to see inside
          </button>
        </div>
      )}
    </aside>
  );
}
