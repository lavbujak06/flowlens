// Copies the built command, viewer and example into plugin/, which is what Claude Code installs from GitHub.
// Run by `npm run build`. The version comes from packages/cli/package.json, so there is one place to change it.
import { copyFileSync, cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const at = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));

rmSync(at("plugin/lib"), { recursive: true, force: true });
mkdirSync(at("plugin/lib"), { recursive: true });
copyFileSync(at("packages/cli/dist/index.js"), at("plugin/lib/flowlens.mjs"));
cpSync(at("packages/viewer/dist"), at("plugin/lib/viewer"), { recursive: true });
// The map skill does not look for security problems, so its example has none to copy.
const { vulnerabilities, securityChecked, ...example } = JSON.parse(readFileSync(at("examples/voice-notes.flow.json"), "utf8"));
writeFileSync(at("plugin/skills/map/references/example.flow.json"), `${JSON.stringify(example, null, 2)}\n`);
copyFileSync(at("LICENSE"), at("plugin/LICENSE"));

// The bundles contain these packages, and their licences ask for the notice to travel with them.
// IBM Plex keeps its own licence file inside the viewer.
const notices = ["react", "react-dom", "scheduler", "zod"].map((name) => {
  const { version } = JSON.parse(readFileSync(at(`node_modules/${name}/package.json`), "utf8"));
  return `${name} ${version}\n\n${readFileSync(at(`node_modules/${name}/LICENSE`), "utf8").trim()}\n`;
});
writeFileSync(at("plugin/lib/third-party-licenses.txt"), notices.join(`\n${"-".repeat(72)}\n\n`));

const { version } = JSON.parse(readFileSync(at("packages/cli/package.json"), "utf8"));
const manifest = at("plugin/.claude-plugin/plugin.json");
const text = readFileSync(manifest, "utf8");
writeFileSync(manifest, text.replace(/"version": "[^"]*"/, `"version": "${version}"`));
console.log(`plugin/ is ready (version ${version})`);
