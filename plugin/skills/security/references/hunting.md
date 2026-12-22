# Security findings: hunt, then verify

Two different jobs. The hunter is generous and writes down every lead. The checker (a fresh reader, see `verifier.md`) is skeptical and tries to kill each lead. Nothing is saved until a checker has looked at it. A single pass is never complete: the first read always misses things, and the same reader who found a problem is the worst judge of it.

## What counts, and what does not

Report a finding only when you can name the code, the person who can exploit it, what they do, and what damage results. Be at least 80% sure it is a real, exploitable problem.

**Do not report (these are excluded on purpose):**
- Denial of service, resource exhaustion, and missing rate limits or attempt limits (including "no limit on login guesses" and unbounded requests). Not security findings here.
- Regular-expression slowness (ReDoS).
- Hardening gaps with no demonstrated attack (but storing passwords in plain text or with a fast unsalted hash, committed real secrets, and missing session renewal at login are concrete weaknesses, not hardening: report them): missing security headers, cookie flags, CSRF tokens on routes with no state change, weak-but-unused crypto settings, missing input validation that does not reach a dangerous sink.
- Open redirects.
- Secrets stored in files that are not tracked or not shipped (a `.env` that is gitignored). A secret **written into tracked source code** is reportable.
- Style, missing tests, outdated dependencies you did not check, theoretical problems with no path to exploit, anything in dev-only code, anything in tests.
- Findings in documentation or example files.

If you are unsure whether something is excluded, leave it out.

## Severity anchors

Severity is never higher than the damage you can describe. If you cannot state the concrete damage in one sentence, the severity is lower than it feels.

- **critical**: an unauthenticated visitor runs code on the server, reads or writes the whole data store, or takes over any account.
- **high**: fully defeats a control the app clearly means to enforce: login bypass, one user reading or changing another user's data, script a visitor stores that runs in other users' browsers, code execution by a signed-in user, the server fetching attacker-chosen internal addresses.
- **medium**: a real violation with limited reach or an uncommon precondition: a specific field leaks, one user can affect only their own session, needs a rare setup.
- **low**: exposes non-secret internals (versions, paths) or weakens a protection without defeating it.

## Hunt

Work from `.flowlens/entry-points.md`, then go back to the code.

1. **Every entry point.** Use Grep to list each route, handler, webhook, scheduled job and command. Compare siblings: an entry point that checks less than its neighbours (caller identity, ownership of the thing touched) is a lead.
2. **Follow input to sinks.** For each place user input enters (query, body, headers, uploads, URL parts, stored data later displayed), follow it to where it is used: a database query, a shell or file call, `eval` or dynamic code, XML or other parsers, an outgoing web request, a page being rendered. Note every step that cleans or checks it.
3. **Secrets sweep (always).** Grep the whole repository, config and example folders included, for key, secret, token, password and connection-string assignments whose value is a literal string (not read from the environment), and for `.env` files that are tracked. Look at every hit: a real-looking value in tracked code or config is a candidate even if it is also used as a default. Placeholders in example or test files are not, but a placeholder or default that the running app actually uses as its signing or encryption key is.
3b. **Other whole-repository searches** for patterns you may not have read: queries built by joining text, `eval`/`exec`/`spawn`, deserialisers, raw HTML output, debug switches, password handling, token generation (is it random enough to guess?), and session setup.
4. **Checklist sweep.** Before the second wave, answer each of these from the code, one line each in your notes: how passwords are stored (plain, fast hash, or a slow salted hash); whether secrets (session secret, keys, database passwords) are written in tracked files; whether a new session id is issued at login; whether sensitive personal or financial fields (tax numbers, bank details, ID numbers) are stored or returned unprotected; whether state-changing forms have any forgery protection; whether every file, query and outbound-request call that takes user input is guarded. A "no" or "unprotected" is a candidate.
5. **Second wave.** After the first list, reread the entry points that produced no lead and ask: what would an attacker try here that I did not check? Add what you find.

Write `.flowlens/candidates.json`: an array of objects with `id` (short kebab-case), `title`, `files` (real paths), `nodeId` (the flow node it belongs to), `claim` (what you think is wrong, the path from input to damage, in plain words), `severity` (your guess, using the anchors) and `where` (file and line or function). Include doubtful leads; the checker will decide.

## Verify each candidate separately

For every candidate, start a fresh subagent (the Agent tool) with the prompt in `verifier.md`, giving it only the candidate, the project folder and the policy above. Do not give it your reasoning or tell it you believe the claim. Run up to 5 at a time. To save cost, candidates you rate `low` may be checked together, up to 4 per subagent, with the verifier prompt asking for one JSON object per candidate in a list; `medium` and above always get their own subagent. Each returns one of:

- `confirmed`: the checker followed the path through the code and found no check that stops it, and can state the damage. Keep it, `confidence: "high"`.
- `needs_validation`: the path looks real but something could not be settled by reading (runtime config, a dependency's behaviour). Keep it, `confidence: "medium"`, and say in `whatIsWrong` what is unconfirmed.
- `rejected`: a check blocks it, the code is not reachable, or it is on the excluded list. Drop it.

Use the checker's corrected severity if it differs from yours. If the checker's answer is not valid JSON of that shape, ask it again once, then treat the candidate as `needs_validation`.

**No way to start a separate reader** (no Agent tool)? Do the check yourself in a deliberate second pass: for each candidate, discard your earlier reasoning, reread only the cited code with the verifier's instructions, and say in the final report that findings were checked by you only. Never present a self-check as independent.

## Writing the final entries

Write `.flowlens/list.json`: a list with one entry for each surviving candidate, or an empty list. Each has `title`, `category`, `severity`, `confidence`, `files`, `nodeId`, then `whatIsWrong`, `whyDangerous` (the concrete damage), and `howToFix`, in the reader's terms. Order by severity, worst first.

| field | rule |
|---|---|
| `id` | kebab-case, not used elsewhere on the map |
| `nodeId` | any part of the map |
| `title` | max 120 |
| `category` | `auth`, `access-control`, `injection`, `secrets`, `xss`, `data-exposure`, `crypto`, `config`, `dependency`, `business-logic` |
| `severity` | `low`, `medium`, `high`, `critical` |
| `confidence` | `medium` or `high` |
| `whatIsWrong`, `whyDangerous`, `howToFix` | max 600 each, plain words, no source code |
| `files` | real paths |
