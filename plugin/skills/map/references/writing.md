# Writing for someone who has never coded

The reader built this app by asking for it. They know what the app does, but not how. Write each text for a smart friend who has never seen code.

- Short sentences, one idea each. One to three per field.
- Start with what it does for the person using the app, then how.
- Name things from the app ("the notes list"), not from the code ("the NoteList component").
- Be exact where it matters: real limits, real messages, what is lost. "Files over 25 MB are refused" teaches something. "Handles large files" does not.
- Never write "simply", "just", "leverages", "robust", "seamless" or "handles various".

| | Bad | Good |
|---|---|---|
| summary | "Middleware that validates the JWT." | "Checks that you are signed in before any page opens." |
| rule | "Performs input validation." | "Refuses an email without an @, and a password under 8 characters." |
| dataOut | "Returns a 201 with the DTO." | "Tells the page the note was saved, and gives it the note's number." |
| onFailure | "Errors are handled gracefully." | "Shows 'Try again'. The recording is lost, so you have to record it again." |
| arrow label | "POST /api/notes" | "new note" |

## Hard words

Use a plain word when there is one. When the real word is worth learning, use it and explain it once in the top-level `words` list. The reader can click it wherever it appears.

```json
"words": [{ "word": "session", "means": "The time between signing in and signing out, while the app remembers who you are." }]
```

- `means`: one sentence, at most 200 characters, without other hard words.
- Names of tools the project uses count too: "Postgres", "Redis", "Stripe".
- Most maps need 5 to 15. `flowlens validate` lists common ones you used without explaining them.

## Stories

Top-level `stories`: one to three things people really do with this app, the most important first. The viewer plays each one as a dot that walks over the top level.

```json
"stories": [{ "id": "story-record", "name": "Someone records a note", "steps": [
  { "at": "user", "say": "Taps Record, talks for a minute, then taps Stop." },
  { "at": "web-app", "say": "Collects the sound from the microphone and sends it off." }
] }]
```

- 3 to 10 steps. `at` is a top-level part. Each one needs an arrow, in either direction, to a part the story has already been at, so the story can go back and take another turn.
- `say`: what happens there this time, at most 140 characters. Use a concrete example ("a 3 minute recording"), not a general rule.
- Follow the code. Do not add a step because it sounds likely.
