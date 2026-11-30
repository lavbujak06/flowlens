import { useEffect, useState } from "react";
import { validateFlow, type FlowDocument, type Issue } from "@flowlens/schema";
import { FlowCanvas } from "./canvas/FlowCanvas";
import { Breadcrumbs } from "./breadcrumbs/Breadcrumbs";
import { Inspector } from "./inspector/Inspector";
import { resolveScope } from "./scope";

export default function App() {
  const [doc, setDoc] = useState<FlowDocument | null>(null);
  const [errors, setErrors] = useState<Issue[]>([]);
  const [path, setPath] = useState<string[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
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

  return (
    <div className="flex h-full flex-col">
      <header className="glass border-x-0 border-t-0 px-5 py-3">
        <div className="label-caps mb-1">{doc.project.name}</div>
        <Breadcrumbs trail={trail} onGo={go} />
      </header>
      <main className="flex min-h-0 flex-1">
        {/* key remounts the canvas per level so it re-fits and replays the zoom-in animation */}
        <div key={key} className="fl-zoom h-full min-w-0 flex-1">
          <FlowCanvas children={view.children} edges={view.edges} selectedId={selectedId}
            onSelect={setSelectedId} onDrill={(id) => go([...path, id])} />
        </div>
        {selected && <Inspector node={selected} onClose={() => setSelectedId(null)} onDrill={() => go([...path, selected.id])} />}
      </main>
    </div>
  );
}
