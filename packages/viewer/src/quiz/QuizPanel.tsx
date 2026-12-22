import type { QuizQuestion } from "@flowlens/schema";
import { shuffledOptions } from "./question";

export function QuizPanel({ levelTitle, questions, index, onIndex, answerTo, onAnswer, onRetry, total, totalRight }: {
  levelTitle: string; questions: QuizQuestion[]; index: number; onIndex: (i: number) => void;
  answerTo: (q: QuizQuestion) => string | undefined; onAnswer: (q: QuizQuestion, optionId: string) => void; onRetry: () => void;
  total: number; totalRight: number;
}) {
  const q = questions[index];
  const levelRight = questions.filter((x) => answerTo(x) === x.answerId).length;
  const levelDone = questions.filter((x) => answerTo(x) !== undefined).length;

  return (
    <aside aria-label="Quiz" className="glass flex h-full w-[380px] shrink-0 flex-col border-y-0 border-r-0">
      <div className="border-b border-[var(--neon-faint)] p-4">
        <div className="label-caps">Quiz for this level</div>
        <h2 className="neon-text mt-1 text-base font-semibold tracking-wide">{levelTitle}</h2>
        <div className="mt-3 flex items-center gap-2" role="group" aria-label="Questions">
          {questions.map((x, i) => {
            const a = answerTo(x);
            const color = a === undefined ? "var(--neon-dim)" : a === x.answerId ? "var(--good)" : "var(--bad)";
            return (
              <button key={x.id} onClick={() => onIndex(i)} aria-label={`Question ${i + 1}`} aria-current={i === index}
                className="h-2.5 flex-1 rounded-full" style={{ background: color, opacity: i === index ? 1 : 0.5, boxShadow: i === index ? `0 0 10px ${color}` : "none" }} />
            );
          })}
        </div>
      </div>

      {!q ? (
        <div className="p-4 text-sm text-[var(--ink-muted)]">This level has no questions.</div>
      ) : (
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
          <div className="label-caps">Question {index + 1} of {questions.length}</div>
          <p className="text-base leading-relaxed text-[var(--ink)]">{q.prompt}</p>
          <div className="space-y-2">
            {shuffledOptions(q).map((o, i) => {
              const chosen = answerTo(q);
              const answered = chosen !== undefined;
              const isRight = o.id === q.answerId;
              const isChosen = chosen === o.id;
              const color = answered && isRight ? "var(--good)" : answered && isChosen ? "var(--bad)" : "var(--neon-dim)";
              return (
                <button key={o.id} disabled={answered} onClick={() => onAnswer(q, o.id)}
                  className={`glass flex w-full items-start gap-3 rounded-lg px-3 py-2 text-left text-sm ${answered ? "" : "glass-hover cursor-pointer"}`}
                  style={{ borderColor: color, opacity: answered && !isRight && !isChosen ? 0.5 : 1 }}>
                  <span className="label-caps mt-0.5" style={{ color }}>{String.fromCharCode(65 + i)}</span>
                  <span className="flex-1">{o.text}</span>
                  {answered && isRight && <span style={{ color: "var(--good)" }} aria-label="Correct">✓</span>}
                  {answered && isChosen && !isRight && <span style={{ color: "var(--bad)" }} aria-label="Not quite">✕</span>}
                </button>
              );
            })}
          </div>

          {answerTo(q) !== undefined && (
            <div className="rounded-lg border border-[var(--neon-faint)] bg-black/30 p-3" role="status">
              <div className="label-caps mb-1" style={{ color: answerTo(q) === q.answerId ? "var(--good)" : "var(--bad)" }}>
                {answerTo(q) === q.answerId ? "Correct" : "Not quite"}
              </div>
              <p className="text-sm leading-relaxed">{q.explanation}</p>
              <p className="mt-2 text-xs text-[var(--ink-muted)]">The related parts are lit up on the diagram.</p>
            </div>
          )}
        </div>
      )}

      <div className="space-y-3 border-t border-[var(--neon-faint)] p-4">
        <div className="flex items-center justify-between text-xs text-[var(--ink-muted)]">
          <span>This level: {levelRight} of {questions.length} right{levelDone < questions.length ? ` (${questions.length - levelDone} left)` : ""}</span>
          <span>Whole map: {totalRight} of {total}</span>
        </div>
        <div className="flex gap-2">
          <button onClick={() => onIndex(Math.max(0, index - 1))} disabled={index === 0}
            className="btn-neon flex-1 rounded-lg px-3 py-2 text-xs uppercase tracking-widest disabled:opacity-30">Back</button>
          <button onClick={() => onIndex(Math.min(questions.length - 1, index + 1))} disabled={index >= questions.length - 1}
            className="btn-neon flex-1 rounded-lg px-3 py-2 text-xs uppercase tracking-widest disabled:opacity-30">Next</button>
        </div>
        {levelDone > 0 && (
          <button onClick={onRetry} className="w-full text-center text-xs uppercase tracking-widest text-[var(--ink-muted)] hover:text-[var(--neon)]">Retry this level</button>
        )}
      </div>
    </aside>
  );
}
