import { useEffect, useState } from "react";
import { validateFlow, type FlowDocument, type Issue, type QuizQuestion } from "@flowlens/schema";
import { FlowCanvas } from "./canvas/FlowCanvas";
import { Breadcrumbs } from "./breadcrumbs/Breadcrumbs";
import { Inspector } from "./inspector/Inspector";
import { VulnerabilitiesTab } from "./vulns/VulnerabilitiesTab";
import { QuizPanel } from "./quiz/QuizPanel";
import { useStoredAnswers } from "./quiz/storage";
import { questionKey } from "./quiz/question";
import { resolveScope, findNodePath, allQuestions } from "./scope";

type Tab = "map" | "quiz" | "vulns" | "gaps";

/** Why the newest flow.json is not on screen. */
type Problem = { kind: "unreadable" } | { kind: "invalid"; errors: Issue[] };

async function readMap(): Promise<unknown> {
  try {
    const res = await fetch("/flow.json", { cache: "no-store" });
    if (res.ok) return await res.json();
  } catch { /* missing, or half-written */ }
  // Plain `vite dev` has no map to serve, so it uses the example. Shipped builds never contain it:
  // showing another project in place of the reader's own would be worse than showing nothing.
  if (import.meta.env.DEV) return (await import("../../../examples/voice-notes.flow.json")).default;
  return null;
}

export default function App() {
  const [doc, setDoc] = useState<FlowDocument | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);

  useEffect(() => {
    let latest = 0;
    const load = async () => {
      const mine = ++latest;
      const json = await readMap();
      if (mine !== latest) return; // a newer change is already loading
      if (json === null) { setProblem({ kind: "unreadable" }); return; }
      const r = validateFlow(json);
      // A map that only needs better content is still worth showing. `flowlens validate` lists what to fix.
      if (r.doc && r.viewable) { setDoc(r.doc); setProblem(null); }
      else setProblem({ kind: "invalid", errors: r.issues.filter((i) => i.level === "error") });
    };
    load();
    // The CLI tells the page when flow.json is rewritten.
    const events = typeof EventSource === "undefined" ? null : new EventSource("/__events");
    events?.addEventListener("message", () => { load(); });
    return () => { latest = -1; events?.close(); };
  }, []);

  if (!doc) return problem ? <NoMap problem={problem} /> : <div className="label-caps p-6">Loading…</div>;
  return (
    <div className="flex h-full flex-col">
      {problem && (
        <div role="alert" className="border-b px-5 py-2 text-sm" style={{ borderColor: "var(--danger)", color: "var(--ink)" }}>
          {problem.kind === "unreadable"
            ? "Waiting for a valid flow.json. You are looking at the last good version of your map."
            : "The newest flow.json has errors, so you are looking at the last good version. Run flowlens validate to see them."}
        </div>
      )}
      {/* A different project starts fresh, with its own saved answers. */}
      <div className="min-h-0 flex-1"><Viewer key={doc.project.name} doc={doc} /></div>
    </div>
  );
}

function NoMap({ problem }: { problem: Problem }) {
  if (problem.kind === "unreadable")
    return (
      <div role="alert" className="p-6">
        <h1 className="mb-2 text-lg font-semibold">Waiting for a valid flow.json</h1>
        <p className="text-sm">The file is missing or not finished yet. This page updates by itself when it is ready.</p>
      </div>
    );
  return (
    <div role="alert" className="p-6">
      <h1 className="mb-2 text-lg font-semibold" style={{ color: "var(--danger)" }}>This flow.json is not valid</h1>
      <ul className="list-disc pl-5 text-sm">{problem.errors.map((e, i) => <li key={i}><code>{e.path}</code> {e.message}</li>)}</ul>
    </div>
  );
}

function Viewer({ doc }: { doc: FlowDocument }) {
  const [requestedPath, setPath] = useState<string[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("map");
  const [qIndex, setQIndex] = useState(0);
  // Answers live in this browser only, stored per question text (see questionKey).
  const [answers, setAnswers] = useStoredAnswers(`flowlens:answers:${doc.project.name}`);
  const answerTo = (q: QuizQuestion) => answers[questionKey(q)];

  const go = (next: string[]) => { setPath(next); setSelectedId(null); setQIndex(0); };

  const { view, trail } = resolveScope(doc, requestedPath);
  // After a live reload the level you were in may be gone; continue from the deepest one that still exists.
  const path = trail[trail.length - 1]!.path;
  const key = path.join("/") || "root";
  const selected = tab === "map" ? view.children.find((c) => c.id === selectedId) ?? null : null;
  const flagged = new Set(doc.vulnerabilities.flatMap((v) => findNodePath(doc.children, v.nodeId) ?? []));

  // In the quiz, an answered question lights up the parts of the diagram it was about.
  const question = tab === "quiz" ? view.quiz[Math.min(qIndex, view.quiz.length - 1)] : undefined;
  const highlight: Record<string, "right" | "wrong"> = {};
  if (question && answerTo(question) !== undefined) {
    const result = answerTo(question) === question.answerId ? "right" : "wrong";
    question.focusNodeIds.forEach((id) => { highlight[id] = result; });
  }
  const everything = allQuestions(doc);
  const totalRight = everything.filter((q) => answerTo(q) === q.answerId).length;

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
    view.quiz.forEach((q) => { delete next[questionKey(q)]; });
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
          {selected && <Inspector node={selected} findings={doc.vulnerabilities.filter((v) => v.nodeId === selected.id)}
            findingsInside={doc.vulnerabilities.filter((v) => v.nodeId !== selected.id && findNodePath([selected], v.nodeId)).length}
            onShowFindings={() => setTab("vulns")} onClose={() => setSelectedId(null)} onDrill={() => go([...path, selected.id])} />}
          {tab === "quiz" && (
            <QuizPanel levelTitle={view.title} questions={view.quiz} index={Math.min(qIndex, Math.max(view.quiz.length - 1, 0))}
              onIndex={setQIndex} answerTo={answerTo} onAnswer={(q, opt) => setAnswers({ ...answers, [questionKey(q)]: opt })}
              onRetry={retryLevel} total={everything.length} totalRight={totalRight} />
          )}
        </main>
      )}
    </div>
  );
}
