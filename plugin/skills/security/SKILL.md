---
name: security
description: Look for security problems in a project that has a flowlens map, have each one checked by a separate reader, and show the findings on the map. Use only when the user asks for a security check, or asks whether their app is safe. It costs much more than the map itself.
allowed-tools: Edit(.flowlens/**), Bash(flowlens *)
---

# Security check on a flowlens map

The reader is a beginner who built this app with AI help. Find problems that someone could really use against it, prove them, and explain them in plain words. The findings stay on this computer.

If there is no `flowlens/map.json`, say that the findings are shown on a map, and make the map first with the flowlens:map skill.

**Say what it costs first.** One line, then start: this reads all the sensitive code and starts a separate checker for most leads, so it uses several times as much as the map did. If the user named one feature, check only that.

1. **Learn the project from its map.** Run `flowlens show top`, then `flowlens show <id>` for the parts that handle logins, money, user data, uploads or outside services. Do not read the whole map.
2. **List the ways in.** Write `.flowlens/entry-points.md`: every route, page, webhook, job and command (one line each: path or name, who may call it, whether it checks the caller owns what it touches), where secrets and settings live, and where user input is stored and later shown. It must be complete, because the hunt works from it.
3. **Hunt, then verify.** Read `references/hunting.md` and follow it. Have every lead checked by a fresh reader with the prompt in `references/verifier.md`. Hunting and checking are separate jobs for separate readers.
4. **Save.** Write what survived to `.flowlens/list.json` and run `flowlens findings .flowlens/list.json`. It replaces the earlier list, so include old findings that are still there (they are in `.flowlens/findings.json`). An empty list is a valid and honest answer. If it warns that the map gives a finding away, reword that text with a patch (see the flowlens:update skill).
5. **Open it.** Run `flowlens open` and give the user the address. The findings are under Vulnerabilities.

Finish with a short report: how many findings, how each was checked (independent checker, or "checked by me only" if you had no way to start a separate reader), the most serious one in a sentence, and what you did not look at. Say that this is a list of leads and not a full audit. Do not fix anything unless the user asks. After a fix, the finding goes away with `remove` in a patch.
