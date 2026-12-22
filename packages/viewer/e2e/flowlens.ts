import { test as base, expect, type Page } from "@playwright/test";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const repo = (path: string) => fileURLToPath(new URL(`../../../${path}`, import.meta.url));

/** The example map under another project name, so a test can tell the reader's map from the example. */
export function myMap(change: (doc: any) => void = () => {}): any {
  const doc = JSON.parse(readFileSync(repo("examples/voice-notes.flow.json"), "utf8"));
  doc.project.name = "my-shop";
  doc.title = "My shop";
  change(doc);
  return doc;
}

export interface Running {
  url: string;
  /** Replaces flow.json in one step, as an editor does. */
  write: (content: unknown) => void;
}

/** `open(content)` runs the real `flowlens open` on a map in its own folder. */
export const test = base.extend<{ open: (content: unknown) => Promise<Running> }>({
  open: async ({}, use) => {
    const cleanups: (() => void)[] = [];
    await use(async (content) => {
      const dir = mkdtempSync(join(tmpdir(), "flowlens-e2e-"));
      cleanups.push(() => rmSync(dir, { recursive: true, force: true }));
      const file = join(dir, "flow.json");
      const write = (c: unknown) => {
        writeFileSync(`${file}.tmp`, typeof c === "string" ? c : JSON.stringify(c));
        renameSync(`${file}.tmp`, file);
      };
      write(content);
      const cli = spawn(process.execPath, [repo("packages/cli/dist/index.js"), "open", file, "--wait", "--no-open", "--port", "0"]);
      cleanups.push(() => cli.kill());
      const url = await new Promise<string>((ok, fail) => {
        let out = "";
        const read = (chunk: Buffer) => {
          out += chunk;
          const hit = out.match(/running at (\S+)/);
          if (hit) ok(hit[1]!);
        };
        cli.stdout.on("data", read);
        cli.stderr.on("data", read);
        cli.on("error", fail);
        cli.on("exit", () => fail(new Error(`flowlens open stopped: ${out}`)));
      });
      return { url, write };
    });
    cleanups.reverse().forEach((f) => f());
  },
});

export const tab = (page: Page, name: RegExp) => page.getByRole("tab", { name });
export const node = (page: Page, id: string) => page.locator(`[data-id="${id}"]`);

export { expect };
