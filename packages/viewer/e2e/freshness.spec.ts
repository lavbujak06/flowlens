import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { test, expect, myMap, node, tab } from "./flowlens";

const cli = fileURLToPath(new URL("../../cli/dist/index.js", import.meta.url));
let root: string, running: ChildProcess, url: string;
const write = (path: string, text: string) => { mkdirSync(dirname(join(root, path)), { recursive: true }); writeFileSync(join(root, path), text); };

/** A small project with its map saved in it, opened the way a reader does. */
test.beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), "flowlens-fresh-"));
  const map = myMap(), files = (ns: any[]): string[] => ns.flatMap((n) => [...(n.files ?? []), ...files(n.children ?? [])]);
  for (const f of [...files(map.children), ...map.vulnerabilities.flatMap((v: any) => v.files)]) write(f, "first\n");
  write(".flowlens/flow.json", JSON.stringify(map));
  execFileSync(process.execPath, [cli, "save", ".flowlens/flow.json"], { cwd: root });
  running = spawn(process.execPath, [cli, "open", "--wait", "--no-open", "--port", "0"], { cwd: root });
  url = await new Promise((ok) => { let out = ""; running.stdout!.on("data", (c) => { out += c; const hit = out.match(/running at (\S+)/); if (hit) ok(hit[1]!); }); });
});
test.afterEach(() => { running.kill(); rmSync(root, { recursive: true, force: true }); });

const look = (page: import("@playwright/test").Page) => page.evaluate(() => dispatchEvent(new Event("focus")));

test("a map says when it is behind the code, and which parts", async ({ page }) => {
  await page.goto(url);
  await expect(page.getByText("Up to date")).toBeVisible();
  await expect(tab(page, /vulnerabilities/i)).toContainText("1");

  write("src/app/record/checkSize.ts", "second\n");
  await look(page);
  await page.getByRole("button", { name: "1 part out of date" }).click();
  await expect(node(page, "voice-pipeline")).toHaveAttribute("data-old", "true");
  await expect(node(page, "auth")).not.toHaveAttribute("data-old", "true");
  await page.getByRole("dialog").getByRole("button", { name: "Size check" }).click();
  await expect(page.getByRole("complementary", { name: "About Size check" })).toContainText("The code changed after this was written");

  write(".flowlens/patch.json", JSON.stringify({ update: [{ id: "size-check", inspector: { summary: "Refuses recordings over 50 MB." } }] }));
  execFileSync(process.execPath, [cli, "patch", ".flowlens/patch.json"], { cwd: root });
  await expect(page.getByRole("button", { name: /Up to date/ })).toBeVisible();
  await expect(page.getByRole("complementary", { name: "About Size check" })).toContainText("Refuses recordings over 50 MB.");
});

test("a finding whose code changed says so", async ({ page }) => {
  await page.goto(url);
  for (const f of myMap().vulnerabilities[0].files) write(f, "second\n");
  await look(page);
  await tab(page, /vulnerabilities/i).click();
  await expect(page.getByRole("article")).toContainText("it may be fixed");
});

test("a map that is not saved in a project makes no claim", async ({ page, open }) => {
  const app = await open(myMap());
  await page.goto(app.url);
  await expect(page.getByText("my-shop")).toBeVisible();
  await expect(page.getByText(/up to date|out of date/i)).toHaveCount(0);
});

test("after an update, the map shows what changed and asks about it", async ({ page }) => {
  const question = { ...myMap().quiz[0], id: "q-limit", prompt: "Someone uploads a 40 MB recording. What happens now?", focusNodeIds: ["size-check"] };
  write(".flowlens/patch.json", JSON.stringify({
    say: "Recordings can now be up to 50 MB.",
    update: [{ id: "size-check", inspector: { rule: "Up to 50 MB is fine." } }],
    add: [{ to: "voice-pipeline", question }],
  }));
  execFileSync(process.execPath, [cli, "patch", ".flowlens/patch.json"], { cwd: root });
  await page.goto(url);
  await page.getByRole("button", { name: /What changed/ }).click();
  const box = page.getByRole("dialog", { name: "What changed" });
  await expect(box).toContainText("Recordings can now be up to 50 MB.");
  await box.getByRole("button", { name: /Size check/ }).click();
  const card = page.getByRole("complementary", { name: "About Size check" });
  await card.locator("summary", { hasText: "What changed" }).click();
  await expect(card).toContainText("Files up to 25 MB continue");
  await expect(card).toContainText("Up to 50 MB is fine.");

  await page.getByRole("button", { name: "Whole project" }).click();
  await expect(node(page, "voice-pipeline")).toBeVisible();
  await page.getByRole("button", { name: /What changed/ }).click();
  await box.getByRole("button", { name: "Quiz me on this" }).click();
  const quiz = page.getByRole("complementary", { name: "Quiz" });
  await expect(quiz).toContainText("About your last change");
  await expect(quiz).toContainText("Someone uploads a 40 MB recording");
  await expect(node(page, "size-check")).toBeVisible();
  await quiz.getByRole("button", { name: "Next" }).click();
  await expect(quiz).toContainText("Question 2 of");
  await quiz.getByRole("button", { name: "All questions" }).click();
  await expect(quiz).not.toContainText("About your last change");
});
