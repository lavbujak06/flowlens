# flowlens

flowlens helps you understand code you did not write by hand. Claude Code reads your project and draws a map of it. You click through the map to see what each part does, what goes in and out, and what happens when something fails. Then you can quiz yourself on it.

![The map of a small voice notes app, with each part joined by the data it hands over](docs/map.png)

## Install

You need [Claude Code](https://code.claude.com/docs/en/quickstart) and [Node.js](https://nodejs.org) 18 or newer.

In Claude Code, type:

```
/plugin install flowlens --marketplace lavbujak06/flowlens
```

If that does not work, your Claude Code may be older than 2.1.275. Update it, or use these two lines instead:

```
/plugin marketplace add lavbujak06/flowlens
/plugin install flowlens@flowlens
```

If Claude Code asks you to reload, type `/reload-plugins`.

Install it on your own computer, because the map opens in your browser there.

## Make your first map

1. Open your project in Claude Code.
2. Type `/flowlens:map`, or ask "map how this project works". You can also ask about one thing, such as "map how login works".
3. Claude reads the code, writes `flow.json` in your project and opens the map in your browser.

To see the map again later, ask Claude to "open my flowlens map". If your code has changed a lot, ask for a new map.

In the map:

- Click a part, or scroll in on it, to see how it works inside.
- Click the small **i** on a part to read about it.
- Hold the space bar over a part for a quick look.
- Use the tabs for possible security problems, the parts that were not mapped and the quiz.

## How far to trust it

The map is as good as Claude's reading of your code, and it can be wrong. The security list is a set of leads to check, not an audit. An empty list means none were found, not that there are none.

## Privacy

- **flowlens itself sends nothing anywhere.** It has no account, no tracking and no server of its own. The map is served from your computer to your browser, and other machines cannot reach it.
- **Claude Code does send code to Anthropic.** That is how it reads your project, and it is the same as when you use it for anything else. See [how Claude Code uses data](https://code.claude.com/docs/en/data-usage).
- **Your progress stays in your browser.** That covers quiz answers and the parts you have visited.
- **Look before you share a map.** `flow.json` and the `.flowlens/` notes folder can describe weak spots in your app. If your repo is public, add both to `.gitignore`.

## Update or remove

In a terminal:

```
claude plugin update flowlens@flowlens
claude plugin uninstall flowlens@flowlens
```

## Develop

```
npm install
npm test
npm run build                          # builds everything and refreshes plugin/
npm run test:e2e                       # browser tests of the built viewer (first time: npx playwright install chromium)
npm run dev -w @flowlens/viewer        # viewer on the bundled example
claude --plugin-dir ./plugin           # try the plugin from this folder without installing it
```

- `plugin/` is what people install: the skill, the `flowlens` command and the built viewer. `plugin/lib` is built, so do not edit it by hand. Run `npm run build` and commit the result.
- `packages/schema` holds the map format and its checks, `packages/viewer` the React app and `packages/cli` the `flowlens` command.
- `eval/` runs the skill on test projects and scores it.

To release, raise `version` in `packages/cli/package.json`, run `npm install` and `npm run build`, and commit. People only get an update when the version changes.

The command can also be run by hand:

```
node packages/cli/dist/index.js validate path/to/flow.json    # list any problems; exits 1 if there are errors
node packages/cli/dist/index.js open path/to/flow.json        # show it; the page reloads when the file changes
```

`validate` looks for the files the map names next to `flow.json`; use `--root <dir>` if the project is elsewhere. `open` takes `--port <n>` (default 4173; a free port is used if it is busy) and `--no-open` (print the address only).

## Licence

[MIT](LICENSE). The viewer includes the IBM Plex fonts, under the [SIL Open Font License](packages/viewer/public/ibm-plex-license.txt).
