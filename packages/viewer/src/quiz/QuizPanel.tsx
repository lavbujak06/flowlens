import type { QuizQuestion } from "@flowlens/schema";
import { Mark } from "../icons";
import { Plain } from "../words/Plain";
import { shuffledOptions } from "./question";

export function QuizPanel({ questions, index, onIndex, answerTo, onAnswer, onRetry, total, totalRight, onLeaveChanges }: {
  questions: QuizQuestion[]; index: number; onIndex: (i: number) => void;
  answerTo: (q: QuizQuestion) => string | undefined; onAnswer: (q: QuizQuestion, optionId: string) => void; onRetry: () => void;
  total: number; totalRight: number;
  /** Set while the questions are only those about the last change. */
  onLeaveChanges?: () => void;
}) {
  const q = questions[index], score = <p className="score">Whole map: {totalRight} of {total} right</p>;
  if (!q) return <aside className="card quiz" aria-label="Quiz"><p className="summary">This level has no questions. Go back up, or into another part.</p>{score}</aside>;

  const chosen = answerTo(q), answered = chosen !== undefined, right = chosen === q.answerId, last = index === questions.length - 1;
  const allAnswered = questions.every((x) => answerTo(x) !== undefined);
  return (
    <aside className="card quiz" aria-label="Quiz">
      {onLeaveChanges && <p className="count about-change"><b>About your last change</b><button onClick={onLeaveChanges}>All questions</button></p>}
      <p className="count"><span>Question {index + 1} of {questions.length}</span><span>{questions.filter((x) => answerTo(x) === x.answerId).length} right</span></p>
      <h2>{q.prompt}</h2>
      <div className="options">
        {shuffledOptions(q).map((o) => {
          const result = !answered ? undefined : o.id === q.answerId ? "right" : o.id === chosen ? "wrong" : "off";
          return (
            <button key={o.id} disabled={answered} data-result={result} onClick={() => onAnswer(q, o.id)}>
              <span>{o.text}</span>{result === "right" ? <Mark name="tick" /> : result === "wrong" ? <Mark name="close" /> : null}
            </button>
          );
        })}
      </div>
      {answered && (
        <div className="verdict" data-result={right ? "right" : "wrong"} role="status">
          <b>{right ? "Correct" : "Not quite"}</b><Plain>{q.explanation}</Plain>
        </div>
      )}
      <div className="steps">
        <button disabled={index === 0} onClick={() => onIndex(index - 1)}>Back</button>
        {last && allAnswered ? <button onClick={onRetry}>Retry</button> : <button disabled={last} onClick={() => onIndex(index + 1)}>Next</button>}
      </div>
      {score}
    </aside>
  );
}
