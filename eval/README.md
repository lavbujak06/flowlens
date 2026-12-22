# flowlens eval

Runs the skill with Claude Code on a pinned, sanitized, deliberately vulnerable project and scores the findings against known ground truth.

    npm run build -w flowlens
    node eval/run.mjs dvna --runs 3 --label mine        # or: nodegoat
    node eval/rescore.mjs dvna mine                     # rescore saved runs offline

Cases live in `eval/cases/*.json` (repo, commit, files to strip, expected findings, and `expectedExcluded` items the skill's policy must not report). `sanitize.mjs` removes write-ups, tutorial pages and comments so the model cannot read the answers. Matching is loose (right file plus same category or keyword). "unlisted" findings need a human look: they may be real problems the case does not list. The quiz line shows how often the right answer is the longest option, to catch a quiz that is guessable.

## Quiz answerability

    node eval/quizcheck.mjs <flow.json> <projectDir> [--n 12]

A fresh read-only `claude -p` answers a sample of the file's questions from the code. A mismatch, or "not derivable", marks a question that is ambiguous or wrong.
