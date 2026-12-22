---
name: quick
description: Answer one question about how a feature works ("how does login work?") with a small flowlens map of 4 to 8 parts, in a few minutes. Use when the user asks how one thing in their project works and wants to see it, or asks for a quick map. For the whole project use flowlens:map.
allowed-tools: Edit(.flowlens/**), Bash(flowlens *)
---

# A quick map of one feature

Answer one question with one small picture. Keep it cheap: no other agents, no security check, and stop reading as soon as you can answer.

If the user gave no question, ask which feature they want to understand.

If `flowlens/map.json` exists, run `flowlens show top` first. When a part already covers the question, answer from it (`flowlens show <id>`), run `flowlens open`, tell the user which part to click, and stop.

1. **Find the way in.** Use Grep to find the page, route or command where the feature starts. Follow the data from there to where it ends up, and read only those files, usually 3 to 10. Read what happens when something fails. Follow it back to what the person really sees: a helper can hold an error message that the code calling it never shows. If you need more than about 15 files, the question is too big for this: say so and offer `/flowlens:map`.
2. **Write the map.** First write `.flowlens/.gitignore` with the single line `*`, then `.flowlens/<short-name>.json`, such as `.flowlens/login.json`. The fields are in `../map/references/schema.md`, and how to write for a beginner is in `../map/references/writing.md`. Read both, and nothing else from there.
   - `"scope": "feature"`, and the user's question in `question`.
   - 4 to 8 parts in one level, without `children`. Every part except a person or an outside service lists its `files`.
   - Every arrow has a `proof`, and an `order` that follows the story.
   - One story: the feature, from start to end. Explain hard words in `words`.
   - 2 or 3 quiz questions about what the user would get wrong, each with 3 options of similar length. Ask what happens in a situation, never for a name or a definition.
   - Say what a part does, never how to get around it.
3. **Check it.** Run `flowlens validate .flowlens/<short-name>.json`. Fix every error and warning. If a proof is not found, go back to the code.
4. **Open it.** Run `flowlens open .flowlens/<short-name>.json`. It returns at once.

Answer the question itself in 2 to 4 plain sentences, then give the address. Say that this small map stays on this computer and does not update by itself, and that `/flowlens:map` maps the whole project.
