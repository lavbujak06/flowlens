# flowlens

Local-first codebase visualizer and comprehension trainer. An AI agent (Claude Code) reads your repo using `skill/SKILL.md` and writes `flow.json`; the CLI checks it and a local viewer draws it, with a plain-English inspector, a vulnerabilities tab and a quiz that matches the level you are zoomed into.

Nothing leaves your machine: the viewer runs on `localhost`, and quiz answers stay in your browser.

## Use

```
flowlens validate path/to/flow.json    # list any problems, exit 1 if there are errors
flowlens open path/to/flow.json        # show it in your browser; reloads when the file changes
```

Options for `open`: `--port <n>` (default 4173; a free port is chosen if it is busy) and `--no-open` (print the address only).

## Develop

```
npm install
npm test
npm run dev -w @flowlens/viewer        # viewer on the bundled example
npm run build -w flowlens              # builds the viewer, then the CLI, into packages/cli
node packages/cli/dist/index.js open examples/voice-notes.flow.json
```

Packages: `packages/schema` (types, validator), `packages/viewer` (React app), `packages/cli` (the `flowlens` command).
