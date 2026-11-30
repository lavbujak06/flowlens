import { useEffect, useState } from "react";
import { validateFlow, type FlowDocument, type Issue } from "@flowlens/schema";
import { FlowCanvas } from "./canvas/FlowCanvas";
import { Breadcrumbs } from "./breadcrumbs/Breadcrumbs";
import { Inspector } from "./inspector/Inspector";
import { VulnerabilitiesTab } from "./vulns/VulnerabilitiesTab";
import { resolveScope, findNodePath } from "./scope";

export default function App() {
  const [doc, setDoc] = useState<FlowDocument | null>(null);
  const [errors, setErrors] = useState<Issue[]>([]);
  const [path, setPath] = useState<string[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState<"map" | "vulns">("map");
  const go = (next: string[]) => { setPath(next); setSelectedId(null); };

  useEffect(() => {
    fetch("/mock/voice-notes.flow.json")
      .then((r) => r.json())
      .then((json) => {
        const r = validateFlow(json);
        if (r.doc && r.ok) setDoc(r.doc);
        else setErrors(r.issues.filter((i) => i.level === "error"));
      })
      .catch((e) => setErrors([{ level: "error", path: "$", message: String(e) }]));
  }, []);

  if (errors.length)
    return (
      <div className="p-6">
        <h1 className="mb-2 text-lg font-semibold" style={{ color: "var(--danger)" }}>This flow.json is not valid</h1>
        <ul className="list-disc pl-5 text-sm">{errors.map((e, i) => <li key={i}><code>{e.path}</code> {e.message}</li>)}</ul>
      </div>
    );
  if (!doc) return <div className="label-caps p-6">Loading…</div>;

  const { view, trail } = resolveScope(doc, path);
  const key = path.join("/") || "root";
  const selected = view.children.find((c) => c.id === selectedId) ?? null;
  const flagged = new Set(doc.vulnerabilities.flatMap((v) => findNodePath(doc.children, v.nodeId) ?? []));
  const labelOf = (id: string) => {
    const find = (nodes: typeof doc.children): string | null => {
      for (const n of nodes) {
        if (n.id === id) return n.label;
        if (n.kind !== "module" && n.kind !== "actor" && n.children) { const h = find(n.children); if (h) return h; }
      }
      return null;
    };
    return find(doc.children) ?? id;
  };
  const showVuln = (nodeId: string) => {
    const full = findNodePath(doc.children, nodeId);
    if (!full) return;
    setPath(full.slice(0, -1));
    setSelectedId(nodeId);
    setTab("map");
  };

  return (
    <div className="flex h-full flex-col">
      <header className="glass border-x-0 border-t-0 px-5 py-3">
        <div className="label-caps mb-1">{doc.project.name}</div>
        <div className="flex items-end justify-between gap-4">
          {tab === "map" ? <Breadcrumbs trail={trail} onGo={go} /> : <div className="neon-text font-semibold tracking-wide">Security findings</div>}
          <div role="tablist" className="flex gap-1">
            {([["map", "Map"], ["vulns", `Vulnerabilities (${doc.vulnerabilities.length})`]] as const).map(([id, label]) => (
              <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
                className={`rounded-lg px-3 py-1.5 text-xs uppercase tracking-widest ${tab === id ? "btn-neon" : "text-[var(--ink-muted)] hover:text-[var(--neon)]"}`}>{label}</button>
            ))}
          </div>
        </div>
      </header>
      {tab === "vulns" ? (
        <main className="min-h-0 flex-1 overflow-y-auto">
          <VulnerabilitiesTab vulns={doc.vulnerabilities} nodeLabel={labelOf} onShow={(v) => showVuln(v.nodeId)} />
        </main>
      ) : (
      <main className="flex min-h-0 flex-1">
        {/* key remounts the canvas per level so it re-fits and replays the zoom-in animation */}
        <div key={key} className="fl-zoom h-full min-w-0 flex-1">
          <FlowCanvas children={view.children} edges={view.edges} selectedId={selectedId} flagged={flagged}
            onSelect={setSelectedId} onDrill={(id) => go([...path, id])} />
        </div>
        {selected && <Inspector node={selected} onClose={() => setSelectedId(null)} onDrill={() => go([...path, selected.id])} />}
      </main>
      )}
    </div>
  );
}
