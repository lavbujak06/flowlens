---
name: flowlens
description: Map how a codebase works as a flow.json (drill-down diagram, plain-English explanations, security findings and quiz questions) and open it with the flowlens CLI. Use when the user asks how their project works, wants to understand or be quizzed on their code, or asks for a flowlens map or a security check of what the app does.
---

# flowlens: map a codebase for someone who did not write it

The reader is a beginner who built this app with AI help and cannot yet explain it. Your job is to write one file, `flow.json`, that shows how data moves between the project's parts, then open it in their browser. Never put source code in it. Describe everything in plain words.

## 1. Orient (cheap first)

1. Read `CLAUDE.md`, `README`, `package.json` (or the equivalent manifest) and the top-level folder list. Stop reading broadly once you know the stack and entry points.
2. Decide the scope. If the user named a feature ("how does login work?"), map only that feature (`"scope": "feature"`). Otherwise map the whole project (`"scope": "project"`). Put their question in `question`.
3. Skip: `node_modules`, build output, lockfiles, generated files, tests (unless the question is about them), vendored code.

### Large or unusual projects

- **Count before you read.** List the top-level folders with a rough file count each. Every top-level app, package or service must end up either mapped as its own top-level node or named in your final report as not mapped. Do not silently leave one out. In a monorepo, treat each app or package as its own system.
- **Spend depth where it matters.** In a big project you cannot read everything. Read entry points first, then the code that handles logins, money, user data, file uploads, and calls to outside services. Drill those nodes down to modules. Leave quiet areas (styling, content, build scripts) as one node each and say in its `summary` that it was only skimmed.
- **No README or notes?** Work from the manifest files, entry points and folder names, and say so in your report.
- **A library, not an app?** There is no user flow, so map how a caller's request travels through the library's public entry point to its core and back.
- **Generated or data folders** (large JSON, images, migrations) are not logic: name them in one node at most.

## 2. Trace the real logic

Follow data, not folders. Start at an entry point (a page, route, webhook, job or command) and follow what it hands to the next piece until it reaches storage, an external service or the user. For each hop ask: what goes in, what rule is applied, what comes out, what happens on failure. Read the actual code for every hop you will describe. If you did not read it, do not describe it.

## 3. Build the tree

`flow.json` is a recursive tree. Every node that has `children` is one zoom level and owns that level's `edges` and `quiz`.

- Top level: 2 to 9 nodes. The top level shows the whole picture; lower levels show how one node works inside.
- Nodes with `kind: "module"` are the floor: they list the `files` they stand for and have no children. `actor` nodes (a user, an outside system) are also leaves.
- `system`, `feature` and `step` nodes may have children. Only add children where there is something worth seeing. Keep depth to 4 or less in practice (hard limit 6).
- An edge is data handed from one node to another **within the same level**. Label it with what is handed over ("audio file", "user id"), not how.
- Pick each icon from the fixed list in `references/schema.md`. Do not invent icons.
- Keep labels under 32 characters. Use kebab-case ids, unique across the whole file.

For each node fill the five inspector fields (summary, dataIn, rule, dataOut, onFailure) in short, plain sentences. `onFailure` must say what really happens, which you only know if you read the error handling. If the code does nothing on failure, say so.

## 4. Vulnerabilities

Add an entry only when you can point to the code and explain a concrete way it goes wrong. Attach it to the node where it lives (`nodeId`) and list the real files.

Check at least: missing or bypassable auth checks, user A reading user B's data, user input reaching a database query, shell command or page unescaped, secrets in code or exposed to the browser, unvalidated uploads, trusting client-side checks, costly calls anyone can trigger.

Do not report: style issues, missing tests, theoretical problems with no path to exploit, anything in dev-only code, dependency versions you did not check. Before keeping a finding, try to refute it: is there a check earlier in the flow that already blocks it? If so, drop it. Set `confidence` to `high` only if you traced the full path. Explain in the reader's terms: what is wrong, why it is dangerous, how to fix it. An empty `vulnerabilities` array is a valid and honest answer.

## 5. Quiz

Each zoom level needs 2 to 5 multiple-choice questions (3 or 4 options) that test whether the reader understood **that level**, not trivia. Good: "A user uploads a file that is too big. What happens next?" Bad: "What is the name of the route file?" Put the right answer in a random position, make wrong options plausible, and explain why in `explanation`. `focusNodeIds` names the nodes of that level the question is about (they must be in the same level). Never put code in a question or option.

## 6. Validate, then open

1. Write the file as `flow.json` in the project root (or the path the user gave). Write the JSON directly with your file-writing tool. Do not generate it with a helper script, which only adds a step that can fail.
2. Run `npx flowlens validate flow.json`. It lists each problem with a JSON path. Fix every error and run it again until it says the file is valid. Do not tell the user it is done before this passes.
3. Run `npx flowlens open flow.json`. Tell the user the address it prints, and that editing `flow.json` reloads the page.

## 7. Report

End with three or four lines: what you mapped, how many findings (and the most serious one in a sentence), and anything you could not follow (dynamic code, missing files). Say which top-level folders or apps you did not map and what you only skimmed. Do not paste the JSON.

See `references/schema.md` for the exact fields and limits, and `examples/voice-notes.flow.json` in the flowlens repo for a complete example.
