---
name: map
description: Map how a codebase works (drill-down diagram, plain-English explanations, independently verified security findings and quiz questions) save the map in the repo and open it in the browser. Use when the user asks how their project works, wants to understand or be quizzed on their code, or asks for a flowlens map or a security check of what the app does.
allowed-tools: Edit(.flowlens/**), Bash(flowlens *)
---

# flowlens: map a codebase for someone who did not write it

The reader is a beginner who built this app with AI help and cannot yet explain it. Your job is to write one file, `.flowlens/flow.json`, that shows how data moves between the project's parts, then save it with their code and open it in their browser. Never put source code in it. Describe everything in plain words.

The work has four phases. Work in a `.flowlens/` folder in the project. It stays on this computer, so before anything else write `.flowlens/.gitignore` with the single line `*`. Do not skip a phase: one pass over the code is not enough, which is why finding problems and checking them are separate jobs done by separate readers.

| Phase | Output | Details |
|---|---|---|
| A. Map | `.flowlens/context.md` and the tree | this file, sections 1 to 3 |
| B. Hunt | `.flowlens/candidates.json` | `references/security.md` |
| C. Verify | a verdict per candidate | `references/verifier.md` |
| D. Write | `.flowlens/flow.json`, quiz, validate, save | sections 4 and 5, `references/quiz.md` |

**Is there a map already?** If `flowlens/map.json` exists and the user wants it brought up to date, use the flowlens:update skill instead: it costs far less. If they only want to see it, run `flowlens open`. If there is only a `flow.json` in the project root, it comes from an older version. `flowlens save flow.json` turns it into the new form. Then ask before deleting the old file.

## 1. Orient (cheap first)

1. Read `CLAUDE.md`, `README`, `package.json` (or the equivalent manifest) and the top-level folder list. Stop reading broadly once you know the stack and entry points.
2. Decide the scope. If the user named a feature ("how does login work?"), map only that feature (`"scope": "feature"`). Otherwise map the whole project (`"scope": "project"`). Put their question in `question`.
3. Skip: `node_modules`, build output, lockfiles, generated files, tests (unless the question is about them), vendored code.
4. **Count before you read.** List the top-level folders with a rough file count each. If the project has more than about 300 source files or more than 4 top-level apps or services, read `references/large-repos.md` now and follow it for the mapping. Every top-level app, package or service must end up either mapped as its own top-level node or listed in `notMapped` with a one-line reason (the viewer shows it in a "Not mapped" tab). Do not silently leave one out. Do not list tests, lockfiles or generated files.
5. **Spend depth where it matters.** Read entry points first, then the code that handles logins, money, user data, file uploads and calls to outside services. Leave quiet areas (styling, content, build scripts) as one node and say in its `summary` that it was only skimmed.
6. No README? Work from manifests, entry points and folder names, and say so in the report. A library has no user flow: map how a caller's request travels through the public entry point to the core and back. Generated or data folders (large JSON, images, migrations) are not logic: name them in one node at most.

## 2. Trace the real logic

Follow data, not folders. Start at an entry point (a page, route, webhook, job or command) and follow what it hands to the next piece until it reaches storage, an external service or the user. For each hop ask: what goes in, what rule is applied, what comes out, what happens on failure. Read the actual code for every hop you will describe. If you did not read it, do not describe it.

Write `.flowlens/context.md` as you go, in plain notes: the stack, every entry point (one line each: path or name, who may call it, whether it checks the caller owns what it touches), where secrets and config live, where user input is stored and later shown, and what you could not follow. Phase B works from this file, so it must be complete, not a summary.

## 3. Build the tree

The map is a recursive tree. Every node that has `children` is one zoom level and owns that level's `edges` and `quiz`.

- Top level: 2 to 9 nodes. The top level shows the whole picture; lower levels show how one node works inside (also 2 to 9).
- Only a large project (see `references/large-repos.md`) may go above 9 at the top, up to 30, and only for parts that are truly separate, such as different services. Above 14 the viewer folds the least connected parts into numbered dots. Never split a part just to reach a higher number.
- Nodes with `kind: "module"` are the floor: they list the `files` they stand for and have no children. `actor` nodes (a user, an outside system) are also leaves.
- A `system`, `feature` or `step` with nothing inside also lists its `files`. The files are how flowlens notices that a part is out of date, so list every file whose logic the part describes, and only those.
- `system`, `feature` and `step` nodes may have children. Only add children where there is something worth seeing. Keep depth to 4 or less in practice (hard limit 6).
- Every node must have at least one edge to another node in its level. If nothing connects to it, either you missed a handoff or it belongs in `notMapped`.
- An edge is data handed from one node to another **within the same level**. Label it with what is handed over ("audio file", "user id"), not how.
- Pick each icon from the fixed list in `references/schema.md`. Do not invent icons.
- Keep labels under 32 characters. Use kebab-case ids, unique across the whole file.

For each node fill the five inspector fields (summary, dataIn, rule, dataOut, onFailure) in short, plain sentences. `onFailure` must say what really happens, which you only know if you read the error handling. If the code does nothing on failure, say so.

## 4. Vulnerabilities (phases B and C)

Read `references/security.md` and follow it: hunt into `.flowlens/candidates.json`, then have every candidate checked by a fresh reader using `references/verifier.md`. Only candidates that survive go into `vulnerabilities`. Confirmed ones get `confidence: "high"`; ones the checker could not settle get `"medium"`. An empty `vulnerabilities` array is a valid and honest answer.

## 5. Quiz

Read `references/quiz.md`. Each zoom level needs 2 to 5 questions built from what you actually read, testing whether the reader could act on it, not recall it.

**Keep findings out of the rest of the map.** The findings stay on this computer, but the map goes in the repo, where strangers may read it. In labels, inspector fields, arrows, quiz and `notMapped`, say what a part does and never that a check is missing or how to get around one. If `onFailure` or `rule` cannot be told honestly without giving away a finding, describe the normal behaviour only.

## 6. Validate, save, then open

1. Write the file as `.flowlens/flow.json`. Write the JSON directly with your file-writing tool. Do not generate it with a helper script, which only adds a step that can fail.
2. Run `flowlens validate .flowlens/flow.json`. The `flowlens` command comes with this plugin, so there is nothing to install. It lists each problem with a JSON path. Fix every error and run it again until it says the file is valid. It also prints warnings. Fix these too: a file that does not exist (look up the real path), explanations that are too short or repeated (say what each part really does), and a quiz whose right answer is usually the longest option (lengthen the wrong ones). A "may be source code" warning needs a look: reword it if it is code, leave it if it is an ordinary sentence. Do not tell the user it is done before the errors are gone and every other warning is dealt with.
3. Run `flowlens save .flowlens/flow.json`. It puts the map and a picture of it in `flowlens/`, and the findings in `.flowlens/`. Fix what it warns about in `.flowlens/flow.json` and save again.
4. Run `flowlens open` in the background, because it keeps running. Tell the user the address it prints. (If the user said not to open it, stop after save.)

## 7. Report

End with a short report: what you mapped; how many findings, how each was checked (independent checker, or "checked by me only" if you had no way to start a separate reader) and the most serious one in a sentence; which top-level folders or apps you did not map and what you only skimmed; anything you could not follow. Say that the `flowlens/` folder can be committed with their code, that the findings stay on this computer, and that the map will be brought up to date after replies that change mapped code (`flowlens auto off` stops that). Do not commit it yourself unless asked. Do not paste the JSON.

See `references/schema.md` for the exact fields and limits, and `references/example.flow.json` for a complete example.
