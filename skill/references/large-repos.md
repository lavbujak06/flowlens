# Large projects: map in parts

Use this when the project has more than about 300 source files, more than 4 top-level apps or services, or when you notice your notes no longer fit in your head. One agent reading everything gets shallow and inconsistent; split by system instead.

1. **Skeleton first.** From the manifests, folder list and entry points, write `.flowlens/skeleton.json`: a valid-looking `flow.json` whose top-level nodes are the systems (each app, package or service), with `id`, `label`, `kind: "system"`, `icon`, a one-line `summary`, and the edges between systems. No children yet. Anything not mapped goes in `notMapped`.
2. **One brief per system.** Write `.flowlens/briefs/<id>.md` for each top-level node: its folder, its entry points, the files that matter (with a line on what each does), what it receives from and hands to the other systems, and what to look out for. Pick the real files with Glob and Grep; do not guess.
3. **Parallel mappers.** For each system start a subagent (Agent tool, up to 5 at a time) with its brief, the schema reference and these instructions: read the code in its brief, then write `.flowlens/parts/<id>.json`, the complete node for that system with its `children`, `edges`, inspector fields and quiz, following sections 2, 3 and 5 of this skill. The part's `id` must equal the skeleton node's id. It must write the JSON directly, and report anything it could not follow.
4. **Assemble.** Run `npx flowlens assemble .flowlens/skeleton.json .flowlens/parts -o flow.json`. It replaces each skeleton node with its part and warns about any system left without one. Then add the top-level quiz yourself.
5. **Hunt per system.** Run the security hunt (`security.md`) once for each system that handles logins, money, user data, uploads or outside services, using that system's brief as its context. Verify every candidate as usual.
6. Validate and report as usual. In the report, name each system that got only a skim.

If subagents are not available, do the same loop yourself one system at a time, clearing your notes between systems, and say in the report that the map was built sequentially.
