# Quiz: test understanding, not memory

Each zoom level that has children needs 2 to 5 multiple-choice questions (3 or 4 options). Aim for 4 on the top level and on any level with five or more children, and at least 3 elsewhere; fewer than that is too little to tell whether the reader understood the level. Write them after the map and findings are done, from what you read, because a question you cannot answer from the code is a bad question.

## What to ask

Pick from these four kinds, mixed within a level:

1. **Scenario ("what would happen if")**: a concrete situation and what the app does. "A user uploads a file that is too big. What happens next?"
2. **Debugging**: a symptom and where to look first. "Notes save but never show up in the list. Which step is the first place to check?"
3. **Decision**: why the project is built this way. "Why does the app check the owner of a note on the server rather than hiding the button?"
4. **Trace**: follow the data. "Which part receives the audio file right after the recorder?"

Where it fits, ask the reader to predict before the answer is shown ("what do you expect the app to do when the login token has expired?"), and for the error-handling nodes ask what goes wrong, not just what goes right.

## What never to ask

Definitions ("what is middleware?"), file or folder names, syntax, function names, counts, or anything answerable by pattern-matching words in the question. Never put code in a question or option.

## Writing them

- Exactly one option is clearly right according to the code, and anyone who read the level's nodes can derive it. Do not rely on facts you did not put in the map.
- Wrong options are what a beginner would plausibly believe, not nonsense. Make them as long and as detailed as the right one: if the right option is usually the longest, the quiz can be passed without reading it. `flowlens validate` warns when that happens in more than half the questions.
- `explanation`: say why the right answer is right, and why the most tempting wrong one is wrong, in two or three sentences, in an encouraging tone.
- `focusNodeIds` lists the nodes of that level the question is about.
- **Order does not matter.** The viewer shuffles the options, so put them in any order. Never refer to an option by its letter or position ("option B", "the first answer", "all of the above"): say what the option says.

## Check before you finish

Pick up to four of the questions. For each, start a fresh subagent with only the project folder, the level's node names and the question with its options (no answer, no explanation), and ask it to answer from the code and say which option it picked and why. If it picks a different option, or cannot decide, the question is ambiguous or wrong: rewrite it and ask once more. With no subagent available, do the same yourself from the code and say so in the report.
