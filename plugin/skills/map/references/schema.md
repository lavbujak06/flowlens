# Map file reference

All objects are strict: unknown keys are errors. Run `flowlens validate .flowlens/flow.json` to check.

## Document

| field | rule |
|---|---|
| `schemaVersion` | exactly `"1.0"` |
| `title` | text, max 80 |
| `question` | the user's question, max 300 |
| `scope` | `"project"` or `"feature"` |
| `generatedAt` | ISO date, e.g. `2026-11-30` |
| `project` | `{ name, stack: string[] }` |
| `children` | 2 to 9 nodes; up to 30 for a large project with that many separate parts |
| `edges` | edges between the top-level nodes, at least one; every node must be connected to another |
| `quiz` | 2 to 5 questions about the top level |
| `vulnerabilities` | array, may be empty. `flowlens save` moves it to a private file |
| `notMapped` | optional, up to 30 of `{ name, reason }` (name max 120, reason max 200): real folders, apps or packages you chose not to trace. Required in practice for any project where you left code out |

## Node

Common: `id` (kebab-case, unique file-wide), `label` (max 32), `icon`, `kind`, `inspector`.

- `kind: "actor"`: leaf, no other fields.
- `kind: "module"`: leaf, plus `files: string[]` (at least 1, real paths).
- `kind: "system" | "feature" | "step"`: optional `children` (2 to 9), `edges`, `quiz` (max 5). Without `children`, give `files` (at least 1, real paths). If `children` is present, `edges` must be non-empty and `quiz` must have at least 2 questions.

Maximum depth 6.

Icons: `user`, `screen`, `api`, `service`, `ai-model`, `database`, `storage`, `auth`, `external-api`, `file-module`, `decision`, `webhook`, `queue`, `job`, `config`.

`inspector`: `summary`, `dataIn`, `rule`, `dataOut`, `onFailure`. All required, max 400 chars each, plain words.

## Edge

`id`, `from`, `to` (both must be nodes in the same level), `label` (max 80), optional `order` (integer from 1; give every edge in a level an order, or none), `condition` (max 80, for branches), `style` (`"sync"` or `"async"`).

## Quiz question

`id`, `prompt`, `options` (3 to 4 of `{ id, text }`, ids unique, max 8 chars; no two options may say the same thing), `answerId` (one of the option ids), `explanation`, `focusNodeIds` (nodes in the same level).

## Vulnerability

`id`, `nodeId` (any node in the tree), `title` (max 120), `category` (`auth`, `access-control`, `injection`, `secrets`, `xss`, `data-exposure`, `crypto`, `config`, `dependency`, `business-logic`), `severity` (`low`, `medium`, `high`, `critical`), `confidence` (`medium` or `high`), `whatIsWrong`, `whyDangerous`, `howToFix` (max 600 each), `files: string[]`.

## No code in text

Text fields are rejected if they contain clear source code: code fences, arrow functions, `function(`, declarations and imports, `if` statements, `{ key: value }` objects or SQL queries. Ordinary wording such as "import contacts" or "let user in" is fine. Text that only might be code, such as a method call or `req.user`, gets a warning. Write "the user's id" instead of `req.user.id`.
