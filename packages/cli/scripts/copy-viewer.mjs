import { cpSync, rmSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = (p) => fileURLToPath(new URL(p, import.meta.url));
const from = root("../../viewer/dist");
const to = root("../viewer-dist");
if (!existsSync(from)) { console.error("viewer/dist is missing; build the viewer first"); process.exit(1); }
rmSync(to, { recursive: true, force: true });
cpSync(from, to, { recursive: true });
console.log("copied viewer build into packages/cli/viewer-dist");
