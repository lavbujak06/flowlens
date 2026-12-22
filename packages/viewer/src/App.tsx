import { useEffect, useMemo, useRef, useState } from "react";
import { validateFlow, type FlowDocument, type FlowNode, type Issue, type QuizQuestion, type Story } from "@flowlens/schema";
import { MapCanvas } from "./map/MapCanvas";
import type { Arrival, Camera, LensMap } from "./map/lensMap";
import { isFold } from "./map/layout";
import { count } from "./map/text";
import { Breadcrumbs } from "./breadcrumbs/Breadcrumbs";
import { Inspector } from "./inspector/Inspector";
import { VulnerabilitiesTab } from "./vulns/VulnerabilitiesTab";
import { QuizPanel } from "./quiz/QuizPanel";
import { questionKey } from "./quiz/question";
import { useStored } from "./storage";
import { hashOf, readHash, type Spot, type Tab } from "./spot";
import { StoryMenu, StoryPlayer, playable } from "./story/StoryPlayer";
import { WordsProvider } from "./words/Plain";
import { Freshness, useStatus } from "./freshness/Freshness";
import { resolveScope, findNodePath, allQuestions, canDrill, questionsAbout } from "./scope";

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

  if (!doc) return problem ? <NoMap problem={problem} /> : <p className="notice">Loading…</p>;
  return (
    <>
      {problem && (
        <div role="alert" className="banner">
          {problem.kind === "unreadable"
            ? "Waiting for a valid flow.json. You are looking at the last good version of your map."
            : "The newest flow.json has errors, so you are looking at the last good version. Run flowlens validate to see them."}
        </div>
      )}
      {/* A different project starts fresh, with its own saved answers. */}
      <WordsProvider words={doc.words}><Viewer key={doc.project.name} doc={doc} /></WordsProvider>
    </>
  );
}

function NoMap({ problem }: { problem: Problem }) {
  if (problem.kind === "unreadable")
    return (
      <div role="alert" className="notice">
        <h1>Waiting for a valid flow.json</h1>
        <p>The file is missing or not finished yet. This page updates by itself when it is ready.</p>
      </div>
    );
  return (
    <div role="alert" className="notice">
      <h1>This flow.json is not valid</h1>
      <ul>{problem.errors.map((e, i) => <li key={i}><code>{e.path}</code> {e.message}</li>)}</ul>
    </div>
  );
}

const NOWHERE: string[] = [];
const touch = () => matchMedia("(hover: none)").matches;

function Viewer({ doc }: { doc: FlowDocument }) {
  const [place, setPlace] = useState<{ path: string[]; arrival: Arrival; byKeyboard?: boolean }>(() => ({ path: readHash().path, arrival: null }));
  const [selectedId, setSelectedId] = useState<string | null>(() => readHash().card);
  const [wantedTab, setTab] = useState<Tab>(() => readHash().tab), tab = wantedTab === "gaps" && !doc.notMapped?.length ? "map" : wantedTab;
  const [qIndex, setQIndex] = useState(0);
  /** Which question about the last change is showing, or null for the questions of the level. */
  const [changeAt, setChangeAt] = useState<number | null>(null);
  const [story, setStory] = useState<Story | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [focusFinding, setFocusFinding] = useState<string | null>(null);
  // Answers and ticks live in this browser only. Answers are stored per question text (see questionKey).
  const [answers, setAnswers] = useStored<Record<string, string>>(`flowlens:answers:${doc.project.name}`, {});
  const [opened, setOpened] = useStored<string[]>(`flowlens:opened:${doc.project.name}`, NOWHERE);
  const seen = useMemo(() => new Set(opened), [opened]);
  const status = useStatus(doc);
  const oldParts = useMemo(() => new Set(status?.parts.flatMap((p) => findNodePath(doc.children, p.id) ?? [])), [status, doc]);
  const oldHere = useMemo(() => new Set(status?.parts.map((p) => p.id)), [status]), oldFindings = useMemo(() => new Set(status?.findings), [status]);
  const answerTo = (q: QuizQuestion) => answers[questionKey(q)];

  const map = useRef<LensMap | null>(null), moving = useRef(false), cameras = useRef(new Map<string, Camera>());

  const { view, trail } = resolveScope(doc, place.path);
  // After a live reload the level you were in may be gone; continue from the deepest one that still exists.
  const path = trail[trail.length - 1]!.path, key = path.join("/");
  const here = path.length ? resolveScope(doc, path.slice(0, -1)).view.children.find((n) => n.id === path[path.length - 1]) ?? null : null;
  const selected = tab === "map" && selectedId ? [...view.children, here].find((n) => n?.id === selectedId) ?? null : null;
  const flagged = useMemo(() => new Set(doc.vulnerabilities.flatMap((v) => findNodePath(doc.children, v.nodeId) ?? [])), [doc]);
  // The canvas starts over for another level, and when a remade map changes what this level looks like.
  const drawing = useMemo(() => JSON.stringify([view.children.map((n) => [n.id, n.label, n.icon, n.kind, "children" in n ? n.children?.length : 0]), view.edges]), [view.children, view.edges]);

  const visit = (id: string) => { if (!seen.has(id)) setOpened([...opened, id]); };
  /** True when the reader got here with the Tab key, so the next level should pick up the focus. */
  const byKeyboard = () => !!document.activeElement?.closest(".scene, .crumbs") && document.activeElement.matches(":focus-visible");
  const arrive = (next: string[], arrival: Arrival, focus = false) => { setPlace({ path: next, arrival, byKeyboard: focus }); setSelectedId(null); setQIndex(0); setHovered(null); setChangeAt(null); setStory(null); };

  const goInside = async (id: string) => {
    if (moving.current) return;
    moving.current = true;
    visit(id);
    const keys = byKeyboard();
    const m = map.current;
    // Coming back returns you to the spot you zoomed in on.
    if (m && m.zoomLevel > 1.3) cameras.current.set(key, m.camera()); else cameras.current.delete(key);
    try { await m?.into(id); } finally { moving.current = false; }
    arrive([...path, id], { how: "in" }, keys);
  };
  const goUp = async (next: string[]) => {
    if (moving.current || next.length >= path.length) return;
    moving.current = true;
    const keys = byKeyboard();
    try { await map.current?.outward(); } finally { moving.current = false; }
    arrive(next, { how: "out", from: path[next.length]!, camera: cameras.current.get(next.join("/")) }, keys);
  };
  const open = (node: FlowNode) => {
    if (canDrill(node)) void goInside(node.id);
    else if (tab === "map") { visit(node.id); setSelectedId(node.id); }
  };
  const closeCard = cardCloser(() => setSelectedId(null));
  const showInfo = (id: string) => { visit(id); if (tab === "map" && selected?.id === id) closeCard(); else { setTab("map"); setSelectedId(id); } };
  const switchTab = (next: Tab) => { setTab(next); setFocusFinding(null); setChangeAt(null); setStory(null); setPlace({ path, arrival: null }); };

  // The browser's Back button retraces the way through the map. A refresh stays where you were.
  const spot: Spot = { path, tab, card: selected?.id ?? null }, hash = hashOf(spot), was = useRef(spot);
  useEffect(() => {
    const from = was.current;
    was.current = spot;
    if (hash === hashOf(readHash())) return;
    const moved = from.tab !== tab || from.path.join("/") !== key, opened = !from.card && !!spot.card;
    const url = hash || location.pathname;
    if (moved || opened) history.pushState({ card: opened && !moved }, "", url);
    else history.replaceState(spot.card ? history.state : null, "", url);
  }, [hash]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const back = () => {
      const to = readHash(), from = was.current.path, inside = to.path.length < from.length && from.slice(0, to.path.length).join("/") === to.path.join("/");
      const moved = to.path.join("/") !== from.join("/");
      setStory(null); setChangeAt(null); setTab(to.tab); setSelectedId(to.card);
      if (moved) { setQIndex(0); setPlace({ path: to.path, arrival: inside ? { how: "out", from: from[to.path.length]!, camera: cameras.current.get(to.path.join("/")) } : { how: "in" } }); }
    };
    addEventListener("popstate", back);
    return () => removeEventListener("popstate", back);
  }, []);

  // A story belongs to the version of the map it started on.
  useEffect(() => setStory(null), [doc]);
  const stories = useMemo(() => playable(doc), [doc]);
  const play = (s: Story) => { setSelectedId(null); setHovered(null); setStory(s); };

  useEffect(() => { document.title = `${doc.title} | flowlens`; }, [doc.title]);

  const escape = useRef(() => {});
  escape.current = () => {
    if (story) setStory(null);
    else if (selected) closeCard();
    else if (path.length && (tab === "map" || tab === "quiz")) void goUp(path.slice(0, -1));
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") escape.current(); };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  // In the quiz, an answered question lights up the parts of the map it was about.
  const last = status?.last ?? null, changeQuiz = useMemo(() => (last ? questionsAbout(doc, last) : []), [doc, last]);
  const aboutChange = tab === "quiz" && changeAt !== null && changeQuiz.length > 0;
  const questions = aboutChange ? changeQuiz.map((q) => q.question) : view.quiz;
  const qAt = Math.min(aboutChange ? changeAt : qIndex, Math.max(questions.length - 1, 0)), question = tab === "quiz" ? questions[qAt] : undefined;
  /** The map follows along to the level each question is about. */
  const askAboutChange = (i: number) => {
    const to = changeQuiz[i]!.path;
    if (to.join("/") !== key) arrive(to, { how: "in" });
    setSelectedId(null); setStory(null); setTab("quiz"); setChangeAt(i);
  };
  const highlight: Record<string, "right" | "wrong"> = {};
  if (question && answerTo(question) !== undefined) {
    const result = answerTo(question) === question.answerId ? "right" : "wrong";
    question.focusNodeIds.forEach((id) => { highlight[id] = result; });
  }
  const everything = allQuestions(doc);

  const labelOf = (id: string) => {
    const full = findNodePath(doc.children, id);
    return full ? resolveScope(doc, full.slice(0, -1)).view.children.find((n) => n.id === id)?.label ?? id : id;
  };
  const showPart = (nodeId: string) => {
    const full = findNodePath(doc.children, nodeId);
    if (!full) return;
    arrive(full.slice(0, -1), { how: "in" });
    visit(nodeId);
    setSelectedId(nodeId);
    setTab("map");
  };
  const retryLevel = () => {
    const next = { ...answers };
    questions.forEach((q) => { delete next[questionKey(q)]; });
    setAnswers(next);
    if (aboutChange) askAboutChange(0); else setQIndex(0);
  };

  const gaps = doc.notMapped ?? [], onMap = tab === "map" || tab === "quiz";
  const tabs: [Tab, string, number?][] = [["map", "Map"], ["quiz", "Quiz"], ["vulns", "Vulnerabilities", doc.vulnerabilities.length], ...(gaps.length ? [["gaps", "Not mapped", gaps.length] as [Tab, string, number]] : [])];
  const countable = view.children.filter((n) => n.kind !== "actor"), ticked = countable.filter((n) => seen.has(n.id)).length;
  const panelOpen = !!selected || tab === "quiz", hasStories = tab === "map" && !path.length && !selected && stories.length > 0;

  const storyParts = useMemo(() => story && story.steps.map((s) => s.at), [story]);

  return (
    <div className={`viewer${panelOpen ? " open" : ""}`}>
      {onMap && (
        <main className="stage">
          <MapCanvas key={`${key}|${drawing}`} ref={map} nodes={view.children} edges={view.edges} arrival={place.arrival} panelOpen={panelOpen}
            selectedId={selected?.id ?? null} flagged={flagged} seen={seen} old={oldParts} highlight={highlight}
            story={storyParts} takeFocus={!!place.byKeyboard}
            onOpen={open} onInfo={showInfo} onClear={() => { if (selected) closeCard(); }} onHover={setHovered}
            onUp={() => { if (path.length) void goUp(path.slice(0, -1)); }} />
        </main>
      )}
      <header className="top">
        <div className="where">
          <span className="project">{doc.project.name}</span>
          {onMap && <Breadcrumbs trail={trail} onGo={(p) => void goUp(p)} />}
          {status && <Freshness status={status} onShow={showPart} onQuiz={changeQuiz.length ? () => askAboutChange(0) : undefined} />}
        </div>
        <div className="tabs" role="tablist" onKeyDown={(e) => {
          const at = tabs.findIndex(([id]) => id === tab), to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: tabs.length - 1 }[e.key];
          if (to === undefined) return;
          e.preventDefault();
          const i = (to + tabs.length) % tabs.length;
          switchTab(tabs[i]![0]);
          (e.currentTarget.children[i] as HTMLElement).focus();
        }}>
          {tabs.map(([id, label, n]) => (
            <button key={id} role="tab" aria-selected={tab === id} tabIndex={tab === id ? 0 : -1} onClick={() => switchTab(id)}>{label}{n ? <span>{n}</span> : null}</button>
          ))}
        </div>
      </header>
      {story && tab === "map" && <StoryPlayer key={story.id} story={story} map={map} nameOf={labelOf} onClose={() => setStory(null)} />}
      {tab === "map" && !selected && !story && (
        <div className="caption">
          {hasStories && <StoryMenu stories={stories} onPlay={play} />}
          {here ? <><p><b>{here.label}</b>{here.inspector.summary}</p><button onClick={() => showInfo(here.id)}>Details</button></> : <p>{hintFor(hovered, view.children)}</p>}
          {ticked > 0 && <p className="ticked">{ticked} of {count(countable.length, "part")} opened <button onClick={() => setOpened([])}>Clear ticks</button></p>}
        </div>
      )}
      {selected && (
        <div className="side">
          <Inspector key={selected.id} node={selected} siblings={view.children} edges={view.edges} findings={doc.vulnerabilities.filter((v) => v.nodeId === selected.id)}
            findingsInside={doc.vulnerabilities.filter((v) => v.nodeId !== selected.id && findNodePath([selected], v.nodeId)).length}
            old={oldHere.has(selected.id)} change={last?.parts.find((p) => p.id === selected.id)} onShowFindings={(id) => { switchTab("vulns"); setFocusFinding(id ?? null); }} onClose={closeCard}
            onDrill={selected === here ? undefined : () => void goInside(selected.id)} />
        </div>
      )}
      {tab === "quiz" && (
        <div className="side">
          <QuizPanel questions={questions} index={qAt} onIndex={aboutChange ? askAboutChange : setQIndex} onLeaveChanges={aboutChange ? () => setChangeAt(null) : undefined} answerTo={answerTo} onAnswer={(q, opt) => setAnswers({ ...answers, [questionKey(q)]: opt })}
            onRetry={retryLevel} total={everything.length} totalRight={everything.filter((q) => answerTo(q) === q.answerId).length} />
        </div>
      )}
      {tab === "vulns" && <main className="scroll"><VulnerabilitiesTab vulns={doc.vulnerabilities} checked={doc.securityChecked} focusId={focusFinding} nodeLabel={labelOf} old={oldFindings} onShow={(v) => showPart(v.nodeId)} /></main>}
      {tab === "gaps" && (
        <main className="scroll">
          <div className="page">
            <h1>Not mapped</h1>
            <p className="lead">These parts of the project are not on the map. Nothing here was checked, so do not read the map or the findings as covering them.</p>
            <ul className="card gaps">{gaps.map((g, i) => <li key={i}><b>{g.name}</b><p>{g.reason}</p></li>)}</ul>
          </div>
        </main>
      )}
    </div>
  );
}

/** Closing a card that Back would close anyway goes back, so Back never seems to do nothing. */
const cardCloser = (close: () => void) => () => {
  if ((history.state as { card?: boolean } | null)?.card) history.back(); else close();
};

/** One quiet line that says what a click does here. */
function hintFor(id: string | null, nodes: FlowNode[]): string {
  if (touch()) return "Tap a part to go inside, or hold it to peek";
  if (!id) return "Click a part to go inside it";
  if (isFold(id)) return "Click to zoom in, or hold space to peek";
  const node = nodes.find((n) => n.id === id);
  return node && canDrill(node) ? "Click to go inside, or hold space to peek" : "Click to read about it";
}
