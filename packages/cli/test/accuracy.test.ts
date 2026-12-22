import { expect, it } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
// @ts-expect-error a plain script, without types
import { accuracy } from "../../../eval/accuracy.mjs";

it("scores a map against the code", () => {
  const root = mkdtempSync(join(tmpdir(), "flowlens-accuracy-"));
  const write = (path: string, text: string) => { mkdirSync(dirname(join(root, path)), { recursive: true }); writeFileSync(join(root, path), text); };
  write("src/page.ts", 'import { save } from "./save";');
  write("src/save.ts", 'import db from "./db.js";');
  write("src/db.ts", "export default 1;");
  write("app/main.py", "from .store import keep\n");
  write("app/store.py", "x = 1\n");
  const part = (id: string, ...files: string[]) => ({ id, kind: "system", files });
  const arrow = (from: string, to: string, file: string, text: string) => ({ id: `${from}-${to}`, from, to, proof: { file, text } });
  try {
    const r = accuracy(root, {
      children: [part("page", "src/page.ts"), part("save", "src/save.ts"), part("db", "src/db.ts"), part("main", "app/main.py"), part("ghost", "src/gone.ts")],
      edges: [arrow("page", "save", "src/page.ts", "save"), arrow("page", "main", "src/page.ts", "madeUp")],
    });
    expect(Object.values(r).map((x: any) => [x.hits, x.of, x.wrong])).toEqual([
      [4, 5, ["src/gone.ts"]],
      [4, 5, ["app/store.py"]],
      [1, 2, ["page-main"]],
      [1, 2, ["page-main"]],
      [1, 2, ["save and db"]],
    ]);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
