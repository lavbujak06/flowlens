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
2. Type `/flowlens:map`, or ask "map how this project works".
3. Claude reads the code, saves the map in a `flowlens` folder in your project and opens it in your browser.

To see the map again later, ask Claude to "open my flowlens map".

There are four commands. You can also ask in your own words.

| Type | What it does | How much of your Claude usage |
|---|---|---|
| `/flowlens:quick how does login work?` | A small map that answers one question | Little |
| `/flowlens:map` | A map of the whole project | More, and it grows with the project |
| `/flowlens:security` | Looks for security problems and shows them on the map. Only runs when you ask | Most |
| `/flowlens:update` | Rewrites the parts whose code changed | Little |

In the map:

- Click a part, or scroll in on it, to see how it works inside.
- Click the small **i** on a part to read about it.
- Hold the space bar over a part for a quick look.
- Click **Play a story** to follow one thing through the app, such as someone signing up.
- Click a word with a dotted line to read what it means.
- Use the tabs for the quiz, possible security problems and the parts that were not mapped.

The browser's Back button works. With the keyboard, use Tab and the arrow keys to move, Enter to go inside and Escape to go back.

## Keep it up to date

The map is saved with your code, so you can commit and push it like any other file.

| File | On GitHub? | What it holds |
|---|---|---|
| `flowlens/map.json` | Yes | The map, the explanations and the quiz |
| `flowlens/README.md` and `map.svg` | Yes | A picture of the map that GitHub shows when someone opens the folder |
| `flowlens/files.json` | Yes | Which code each part was made from |
| `.flowlens/` | No, git ignores it | Security findings and Claude's working notes |

To show the picture in your own README, add `![How it works](flowlens/map.svg)`.

After each reply, flowlens checks whether the code behind the map changed. The check takes about a tenth of a second and uses no AI. If something changed, Claude rewrites only those parts, which uses some of your Claude usage. It asks once per change, and after a big change it tells you instead of starting.

To choose when this happens, ask Claude to "update my flowlens map only when I commit" or to "stop updating my flowlens map by itself". You can always type `/flowlens:update`.

The top of the map says "Up to date" or, for example, "3 parts out of date". After an update, click it to see what your last change did to the map, with the old and the new text, and to take a short quiz about it. flowlens never commits or pushes anything itself.

## How far to trust it

The map is as good as Claude's reading of your code, and it can be wrong. Every arrow names a place in the code, and flowlens checks that it is really there. The sentences cannot be checked that way. The security list is a set of leads to check, not an audit. An empty list means none were found, not that there are none.

## Privacy

- **flowlens itself sends nothing anywhere.** It has no account, no tracking and no server of its own. The map is served from your computer to your browser, and other machines cannot reach it.
- **Claude Code does send code to Anthropic.** That is how it reads your project, and it is the same as when you use it for anything else. See [how Claude Code uses data](https://code.claude.com/docs/en/data-usage).
- **Your progress stays in your browser.** That covers quiz answers and the parts you have visited.
- **Security findings stay on your computer.** They are in `.flowlens/`, which git ignores. Claude is told to keep weak spots out of the rest of the map, and flowlens warns when the text seems to give one away. Have a look yourself before you push a map to a public repo.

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

- `plugin/` is what people install: the skills, the `flowlens` command and the built viewer. `plugin/lib` is built, so do not edit it by hand. Run `npm run build` and commit the result.
- `packages/schema` holds the map format and its checks, `packages/viewer` the React app and `packages/cli` the `flowlens` command.
- `eval/` runs the skills on test projects and scores them. `node eval/accuracy.mjs <project>` compares any map with its code.

To release, raise `version` in `packages/cli/package.json`, run `npm install` and `npm run build`, and commit. People only get an update when the version changes.

The command can also be run by hand:

```
node packages/cli/dist/index.js validate path/to/map.json     # list any problems; exits 1 if there are errors
node packages/cli/dist/index.js open path/to/map.json         # show it; the page reloads when the file changes
node packages/cli/dist/index.js help                          # everything else
```

`open` takes `--port <n>` (default 4173; the next free one is used if it is busy), `--no-open` (print the address only) and `--wait` (stay in this terminal instead of running in the background). `stop` stops it again.

## Licence

[MIT](LICENSE). The viewer includes the IBM Plex fonts, under the [SIL Open Font License](packages/viewer/public/ibm-plex-license.txt).
