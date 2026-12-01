import { useEffect, useState } from "react";
import { validateFlow, type FlowDocument, type Issue } from "@flowlens/schema";
import { FlowCanvas } from "./canvas/FlowCanvas";
import { Breadcrumbs } from "./breadcrumbs/Breadcrumbs";
import { Inspector } from "./inspector/Inspector";
import { VulnerabilitiesTab } from "./vulns/VulnerabilitiesTab";
import { QuizPanel } from "./quiz/QuizPanel";
import { useStoredAnswers } from "./quiz/storage";
import { resolveScope, findNodePath, allQuestions } from "./scope";

type Tab = "map" | "quiz" | "vulns" | "gaps";

export default function App() {
  const [doc, setDoc] = useState<FlowDocument | null>(null);
  const [errors, setErrors] = useState<Issue[]>([]);

  useEffect(() => {
    // The CLI serves the user's map at /flow.json. In plain `vite dev` there is none, so use the bundled example.
    const load = async () => {
      try {
        let res = await fetch("/flow.json", { cache: "no-store" });
        let json: unknown;
        try { json = res.ok ? await res.json() : null; } catch { json = null; }
        if (!json) json = await (await fetch("/mock/voice-notes.flow.json")).json();
        const r = validateFlow(json);
        if (r.doc && r.ok) { setDoc(r.doc); setErrors([]); }
        else setErrors(r.issues.filter((i) => i.level === "error"));
      } catch (e) {
        setErrors([{ level: "error", path: "$", message: String(e) }]);
      }
    };
    load();
    // The CLI tells the page when flow.json is rewritten.
    const events = typeof EventSource === "undefined" ? null : new EventSource("/__events");
    events?.addEventListener("message", () => { load(); });
    return () => events?.close();
  }, []);

  if (errors.length)
    return (
      <div className="p-6">
        <h1 className="mb-2 text-lg font-semibold" style={{ color: "var(--danger)" }}>This flow.json is not valid</h1>
        <ul className="list-disc pl-5 text-sm">{errors.map((e, i) => <li key={i}><code>{e.path}</code> {e.message}</li>)}</ul>
      </div>
    );
  if (!doc) return <div className="label-caps p-6">Loading…</div>;
  return <Viewer doc={doc} />;
}

function Viewer({ doc }: { doc: FlowDocument }) {
  const [path, setPath] = useState<string[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("map");
  const [qIndex, setQIndex] = useState(0);
  // Answers live in this browser only; the key changes when a new map is generated.
  const [answers, setAnswers] = useStoredAnswers(`flowlens:quiz:${doc.project.name}:${doc.generatedAt}`);

  const go = (next: string[]) => { setPath(next); setSelectedId(null); setQIndex(0); };

  const { view, trail } = resolveScope(doc, path);
  const key = path.join("/") || "root";
  const selected = tab === "map" ? view.children.find((c) => c.id === selectedId) ?? null : null;
  const flagged = new Set(doc.vulnerabilities.flatMap((v) => findNodePath(doc.children, v.nodeId) ?? []));

  // In the quiz, an answered question lights up the parts of the diagram it was about.
  const question = tab === "quiz" ? view.quiz[Math.min(qIndex, view.quiz.length - 1)] : undefined;
  const highlight: Record<string, "right" | "wrong"> = {};
  if (question && answers[question.id] !== undefined) {
    const result = answers[question.id] === question.answerId ? "right" : "wrong";
    question.focusNodeIds.forEach((id) => { highlight[id] = result; });
  }
  const everything = allQuestions(doc);
  const totalRight = everything.filter((q) => answers[q.id] === q.answerId).length;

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
    setQIndex(0);
    setTab("map");
  };
  const retryLevel = () => {
    const next = { ...answers };
    view.quiz.forEach((q) => { delete next[q.id]; });
    setAnswers(next);
    setQIndex(0);
  };

  const gaps = doc.notMapped ?? [];
  const tabs: [Tab, string][] = [["map", "Map"], ["quiz", "Quiz"], ["vulns", `Vulnerabilities (${doc.vulnerabilities.length})`], ...(gaps.length ? [["gaps", `Not mapped (${gaps.length})`] as [Tab, string]] : [])];

  return (
    <div className="flex h-full flex-col">
      <header className="glass border-x-0 border-t-0 px-5 py-3">
        <div className="label-caps mb-1">{doc.project.name}</div>
        <div className="flex items-end justify-between gap-4">
          {tab !== "vulns" && tab !== "gaps" ? <Breadcrumbs trail={trail} onGo={go} /> : <div className="neon-text font-semibold tracking-wide">{tab === "gaps" ? "Not mapped" : "Security findings"}</div>}
          <div role="tablist" className="flex gap-1">
            {tabs.map(([id, label]) => (
              <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
                className={`rounded-lg px-3 py-1.5 text-xs uppercase tracking-widest ${tab === id ? "btn-neon" : "text-[var(--ink-muted)] hover:text-[var(--neon)]"}`}>{label}</button>
            ))}
          </div>
        </div>
      </header>
      {tab === "gaps" ? (
        <main className="min-h-0 flex-1 overflow-y-auto p-6">
          <p className="mb-4 max-w-2xl text-sm" style={{ color: "var(--ink-muted)" }}>
            These parts of the project are not on the map. Nothing here was checked, so do not read the map or the findings as covering them.
          </p>
          <ul className="max-w-2xl space-y-3">
            {gaps.map((g, i) => (
              <li key={i} className="glass rounded-xl p-4">
                <div className="font-semibold text-[var(--ink)]">{g.name}</div>
                <div className="mt-1 text-sm" style={{ color: "var(--ink-muted)" }}>{g.reason}</div>
              </li>
            ))}
          </ul>
        </main>
      ) : tab === "vulns" ? (
        <main className="min-h-0 flex-1 overflow-y-auto">
          <VulnerabilitiesTab vulns={doc.vulnerabilities} nodeLabel={labelOf} onShow={(v) => showVuln(v.nodeId)} />
        </main>
      ) : (
        <main className="flex min-h-0 flex-1">
          {/* key remounts the canvas per level so it re-fits and replays the zoom-in animation */}
          <div key={`${key}:${tab}`} className="fl-zoom h-full min-w-0 flex-1">
            <FlowCanvas children={view.children} edges={view.edges} selectedId={selectedId} flagged={flagged} highlight={highlight}
              onSelect={setSelectedId} onDrill={(id) => go([...path, id])} />
          </div>
          {selected && <Inspector node={selected} onClose={() => setSelectedId(null)} onDrill={() => go([...path, selected.id])} />}
          {tab === "quiz" && (
            <QuizPanel levelTitle={view.title} questions={view.quiz} index={Math.min(qIndex, Math.max(view.quiz.length - 1, 0))}
              onIndex={setQIndex} answers={answers} onAnswer={(qid, opt) => setAnswers({ ...answers, [qid]: opt })}
              onRetry={retryLevel} total={everything.length} totalRight={totalRight} />
          )}
        </main>
      )}
    </div>
  );
}
