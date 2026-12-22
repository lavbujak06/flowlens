# flowlens

Local-first codebase visualizer and comprehension trainer. An AI agent (Claude Code) reads your repo using `skill/SKILL.md` and writes `flow.json`; the CLI checks it and a local viewer draws it, with a plain-English inspector, a vulnerabilities tab and a quiz that matches the level you are zoomed into.

Nothing leaves your machine: the viewer runs on `localhost`, and quiz answers stay in your browser.

## How it works

1. Put `skill/` in your project as `.claude/skills/flowlens/` (copy the folder).
2. Ask Claude Code: "use the flowlens skill to map how this project works". It reads your code, writes `flow.json`, checks it with `flowlens validate`, and tells you the result.
3. Run `flowlens open flow.json`.

The map is only as good as the agent's reading. It is a guide to the code, not an audit: security findings come from one pass and can differ between runs, and the "Not mapped" tab lists the parts the agent chose not to trace. Treat a finding as a lead to check, and an empty list as "none found", not "none exist".

## Use

```
flowlens validate path/to/flow.json    # list any problems, exit 1 if there are errors
                                       # also warns if a file the map names does not exist
flowlens open path/to/flow.json        # show it in your browser; reloads when the file changes
```

`validate` looks for the files the map names next to `flow.json`; use `--root <dir>` if the project lives elsewhere.

Options for `open`: `--port <n>` (default 4173; a free port is chosen if it is busy) and `--no-open` (print the address only).

## Develop

```
npm install
npm test
npm run build                          # builds the viewer, then the CLI, into packages/cli
npm run test:e2e                       # browser tests of the built viewer (first time: npx playwright install chromium)
npm run dev -w @flowlens/viewer        # viewer on the bundled example
node packages/cli/dist/index.js open examples/voice-notes.flow.json
```

Packages: `packages/schema` (types, validator), `packages/viewer` (React app), `packages/cli` (the `flowlens` command).
