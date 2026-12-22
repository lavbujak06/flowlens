# flowlens eval

Runs the skill with Claude Code on a pinned, sanitized, deliberately vulnerable project and scores the findings against known ground truth.

    npm run build
    node eval/run.mjs dvna --runs 3 --label mine        # or: nodegoat
    node eval/rescore.mjs dvna mine                     # rescore saved runs offline

Cases live in `eval/cases/*.json` (repo, commit, files to strip, expected findings, and `expectedExcluded` items the skill's policy must not report). `sanitize.mjs` removes write-ups, tutorial pages and comments so the model cannot read the answers. Matching is loose (right file plus same category or keyword). "unlisted" findings need a human look: they may be real problems the case does not list. The quiz line shows how often the right answer is the longest option, to catch a quiz that is guessable.

## Quiz answerability

    node eval/quizcheck.mjs <flow.json> <projectDir> [--n 12]

A fresh read-only `claude -p` answers a sample of the file's questions from the code. A mismatch, or "not derivable", marks a question that is ambiguous or wrong.

## Accuracy

    node eval/accuracy.mjs <projectDir> [map.json]

Compares any map with the code it describes. It uses no AI and needs no answer key: it looks up every file and every arrow's proof, and compares the arrows with which files really use each other. A missing arrow is a question, not always a mistake: a map may leave out that everything reads the settings. It cannot judge the sentences.

First results, from 22 December 2026, on three small apps nobody here wrote. The maps were made in one pass by Claude following the skills by hand, not by the installed plugin, so treat them as a first indication. These are the scores before anything was corrected.

| App | Files exist | Code covered | Proofs found | Arrows backed by code | Links shown as arrows |
|---|---|---|---|---|---|
| Flask's example blog (3.1.3) | 6 of 6 | 11 of 11 | 10 of 10 | 9 of 9 | 9 of 9 |
| tldr (3.5.0) | 13 of 13 | 14 of 15 | 8 of 8 | 6 of 6 | 6 of 12 |
| http-server (14.1.1) | 10 of 10 | 13 of 13 | 8 of 8 | 5 of 5 | 5 of 6 |

Some sentences were checked by running the apps: 21 of the 22 that were tried were right. The wrong one said that http-server answers a missing file with a short message, when it sends an empty page. The message is in the code, but the code that calls it never shows it. The skills now warn about that.
