import type { Page } from "@playwright/test";
import { test, expect, myMap, node, tab } from "./flowlens";

const card = (page: Page, label: string) => page.getByRole("complementary", { name: `About ${label}` });
const about = async (page: Page, id: string, label: string) => {
  await node(page, id).hover();
  await page.getByRole("button", { name: `About ${label}` }).click();
};

/** The example with 24 more parts: six around each of four busy ones. */
const bigMap = () => myMap((d) => {
  const [first] = d.children, busy = ["web-app", "voice-pipeline", "user", "notes-db"].filter((id) => d.children.some((c: any) => c.id === id));
  for (let i = 0; i < 24; i++) {
    const id = `small-${i}`;
    d.children.push({ ...structuredClone(first), id, kind: "module", files: ["src/a.ts"], icon: "service", label: `Small ${i}` });
    d.edges.push({ id: `to-${id}`, from: busy[i % busy.length], to: id, label: "a note" });
  }
});

test("one click goes inside a part, and Escape or the path comes back", async ({ page, open }) => {
  const app = await open(myMap());
  await page.goto(app.url);
  await node(page, "voice-pipeline").click();
  await expect(node(page, "size-check")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(node(page, "voice-pipeline")).toBeVisible();
  await node(page, "voice-pipeline").click();
  await expect(node(page, "size-check")).toBeVisible();
  await page.getByRole("navigation", { name: "Zoom level" }).getByRole("button", { name: "Whole project" }).click();
  await expect(node(page, "voice-pipeline")).toBeVisible();
});

test("the small i opens the card without going inside", async ({ page, open }) => {
  const app = await open(myMap());
  await page.goto(app.url);
  await about(page, "voice-pipeline", "Voice pipeline");
  await expect(card(page, "Voice pipeline")).toBeVisible();
  await expect(node(page, "voice-pipeline")).toBeVisible();
  await card(page, "Voice pipeline").getByRole("button", { name: "Go inside" }).click();
  await expect(node(page, "size-check")).toBeVisible();
});

test("the card opens one row at a time", async ({ page, open }) => {
  const app = await open(myMap());
  await page.goto(app.url);
  await node(page, "user").click();
  const rows = card(page, "User").locator("details");
  await rows.nth(0).locator("summary").click();
  await expect(rows.nth(0)).toHaveAttribute("open", "");
  await rows.nth(1).locator("summary").click();
  await expect(rows.nth(1)).toHaveAttribute("open", "");
  await expect(rows.nth(0)).not.toHaveAttribute("open", "");
});

test("line labels stay away until you point at a part", async ({ page, open }) => {
  const app = await open(myMap());
  await page.goto(app.url);
  await expect(node(page, "user")).toBeVisible();
  const labels = page.locator(".label.line.on");
  await expect(labels).toHaveCount(0);
  await node(page, "user").hover();
  await expect(labels).not.toHaveCount(0);
  await expect(node(page, "notes-db")).toHaveCSS("opacity", "0.2");
  await page.mouse.move(5, 400);
  await expect(labels).toHaveCount(0);
});

test("holding space peeks inside, and letting go closes it", async ({ page, open }) => {
  const app = await open(myMap());
  await page.goto(app.url);
  await node(page, "voice-pipeline").hover();
  await expect(node(page, "voice-pipeline")).toHaveClass(/hov/);
  await page.keyboard.down(" ");
  await expect(page.locator(".peek")).toContainText("Size check");
  await page.keyboard.up(" ");
  await expect(page.locator(".peek")).toHaveCount(0);
  await expect(node(page, "voice-pipeline")).toBeVisible();
});

test("opened parts keep a tick after a refresh, until you clear them", async ({ page, open }) => {
  const app = await open(myMap());
  await page.goto(app.url);
  await node(page, "voice-pipeline").click();
  await expect(node(page, "size-check")).toBeVisible();
  await page.reload();
  await expect(node(page, "size-check")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(node(page, "voice-pipeline")).toHaveAttribute("data-seen", "true");
  await page.getByRole("button", { name: "Clear ticks" }).click();
  await expect(node(page, "voice-pipeline")).not.toHaveAttribute("data-seen", "true");
});

test("Ask Claude copies a question that names real files", async ({ page, open, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const app = await open(myMap());
  await page.goto(app.url);
  await about(page, "voice-pipeline", "Voice pipeline");
  await page.getByRole("button", { name: "Ask Claude about this" }).click();
  await expect(card(page, "Voice pipeline")).toContainText("Paste this into Claude Code:");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/"Voice pipeline" part of this project.*Start with \S+/);
});

test("a big project folds its small parts into dots that open when clicked", async ({ page, open }) => {
  const app = await open(bigMap());
  await page.goto(app.url);
  const dot = page.locator(".part.fold:not(.gone)").first(), small = page.locator('[data-id^="small-"].gone');
  await expect(dot).toBeVisible();
  expect(await small.count()).toBeGreaterThan(10);
  await dot.click();
  await expect(small).toHaveCount(0);
  await page.getByRole("button", { name: "Fit the whole map" }).click();
  await expect(small).not.toHaveCount(0);
});

test("parts can be reached and opened with the keyboard", async ({ page, open }) => {
  const app = await open(myMap());
  await page.goto(app.url);
  const name = page.getByRole("button", { name: /^Voice pipeline, go inside/ });
  await expect(name).toBeVisible();
  await page.keyboard.press("Tab");
  await name.focus();
  await page.keyboard.press("Enter");
  await expect(node(page, "size-check")).toBeVisible();
});

test("opening a map contacts nothing but this computer", async ({ page, open }) => {
  const app = await open(myMap()), outside: string[] = [];
  page.on("request", (r) => { if (!r.url().startsWith(app.url) && !r.url().startsWith("data:")) outside.push(r.url()); });
  await page.goto(app.url);
  await expect(node(page, "user")).toBeVisible();
  await tab(page, /vulnerabilities/i).click();
  await expect(page.getByRole("article")).not.toHaveCount(0);
  expect(outside).toEqual([]);
});
