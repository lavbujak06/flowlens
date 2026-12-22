---
name: update
description: Bring an existing flowlens map (flowlens/map.json) up to date after code changed, by rewriting only the parts that are behind. Use when flowlens says parts are out of date, when the user asks to update their map, or to change when it updates by itself.
allowed-tools: Edit(.flowlens/**), Bash(flowlens *)
---

# Update a flowlens map

The map explains this project to a beginner. Change only what the code change made wrong, and keep it cheap: do not read the whole map, and do not read code you already know from this conversation.

1. Run `flowlens status`, unless you were just told which parts are out of date. If it says up to date, tell the user and stop.
2. Run `flowlens show <id> <id>...` with those parts. It prints each part with its arrows and quiz questions. `flowlens show top` prints the top level.
3. Look at what changed in the files (`git diff` helps). For each part decide: is anything the map says now wrong or missing? A rename, new styling or a small fix often changes nothing.
4. Write `.flowlens/patch.json` with only what differs. Every field is optional:

```json
{
  "say": "Recordings can now be up to 50 MB.",
  "update": [{ "id": "size-check", "inspector": { "rule": "Recordings over 50 MB are refused." } }],
  "add": [
    { "to": "voice-pipeline", "node": { "id": "trim-silence", "label": "Trim silence", "icon": "service", "kind": "module", "files": ["src/trim.ts"], "inspector": { "summary": "...", "dataIn": "...", "rule": "...", "dataOut": "...", "onFailure": "..." } } },
    { "to": "voice-pipeline", "edge": { "id": "size-check-to-trim", "from": "size-check", "to": "trim-silence", "label": "accepted recording", "proof": { "file": "src/record.ts", "text": "trimSilence" } } }
  ],
  "remove": ["old-arrow-id"],
  "checked": ["audio-route"],
  "ignore": ["src/components/Button.tsx"]
}
```

- `say`: one plain sentence about what changed for someone who uses the app. The map shows it under "What changed".
- `update`: a part, arrow, question or story by id. Only the fields you give are replaced.
- `add`: a `node`, `edge` or `question`. `to` is the part it goes inside, or `"top"`. A `story` or a `word` (`{ "word": { "word": "...", "means": "..." } }`) needs no `to`.
- `remove`: ids of parts, arrows, questions, stories, or security findings that this change fixed.
- `checked`: parts you looked at that are still right. Every part that was out of date must be in `update` or `checked`.
- `ignore`: new files that do not need a place on the map, such as styling. A new file that belongs to a part goes in that part's `files`, so give the full new list.

5. Run `flowlens patch .flowlens/patch.json`. If it reports errors, nothing was changed: fix the patch and run it again.

Also check what sits around a changed part: its arrows, any quiz question about it, and the part it is inside. Every part needs an arrow, and every arrow a `proof`: a file, and a name that is in it. If the app now behaves differently, add or rewrite one question about the new behaviour, so the user can check that they understood their own change ("Someone uploads a 40 MB recording. What happens now?"). A level holds at most 5 questions, so replace the weakest one if it is full. Skip this for changes nobody would notice. The exact fields are in `../map/references/schema.md`.

Write in short, plain sentences with no source code. The map can end up on GitHub, so never describe an unfixed security problem in it. Explain a new hard word with a `word`. Do not start a security check, and do not commit or push unless the user asked for that.

If git left conflict marks in `flowlens/`, keep one side of every file in that folder, then start at step 1.

Finish with one short sentence saying what changed on the map, such as "Your map now shows the 50 MB limit." If nothing did, say the map is still right.

## When it updates by itself

`flowlens auto each-reply` (the default) updates after a reply that changes mapped code, `flowlens auto on-commit` waits until the change is committed, and `flowlens auto off` waits until the user asks.
