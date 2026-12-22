import type { Page } from "@playwright/test";
import { test, expect, myMap, node } from "./flowlens";

const player = (page: Page) => page.getByRole("region", { name: /^Story:/ });

test("a story walks over the map one stop at a time", async ({ page, open }) => {
  const app = await open(myMap());
  await page.goto(app.url);
  await page.getByRole("button", { name: "Play a story" }).click();
  await page.getByRole("button", { name: /Someone records a note/ }).click();
  await expect(player(page)).toContainText("Taps Record");
  await player(page).getByRole("button", { name: "Pause" }).click();
  await player(page).getByRole("button", { name: "Next stop" }).click();
  await expect(player(page)).toContainText("Collects the sound");
  await expect(node(page, "web-app")).toHaveClass(/now/);
  await expect(node(page, "notes-db")).toHaveCSS("opacity", "0.2");
  await player(page).getByRole("button", { name: "Next stop" }).click();
  await player(page).getByRole("button", { name: "Next stop" }).click();
  await expect(player(page).getByRole("button", { name: "Next stop" })).toBeDisabled();
  await expect(player(page).getByRole("button", { name: "Play again" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(player(page)).toHaveCount(0);
  await expect(node(page, "notes-db")).toHaveCSS("opacity", "1");
});

test("a story plays by itself to the end", async ({ page, open }) => {
  const app = await open(myMap((d) => { d.stories = [{ ...d.stories[0], steps: d.stories[0].steps.map((s: any) => ({ ...s, say: "Hi." })) }]; }));
  await page.goto(app.url);
  await page.getByRole("button", { name: "Play a story" }).click();
  await expect(node(page, "notes-db")).toHaveClass(/now/, { timeout: 15_000 });
  await expect(player(page).getByRole("button", { name: "Play again" })).toBeVisible();
});

test("clicking the map does not lead away from a story", async ({ page, open }) => {
  const app = await open(myMap());
  await page.goto(app.url);
  await page.getByRole("button", { name: "Play a story" }).click();
  await page.getByRole("button", { name: /Someone comes back later/ }).click();
  await node(page, "voice-pipeline").click();
  await expect(player(page)).toBeVisible();
  await expect(node(page, "size-check")).toHaveCount(0);
});

test("a map without stories, or with a broken one, offers none", async ({ page, open }) => {
  const app = await open(myMap((d) => { d.stories = [d.stories[0]]; d.stories[0].steps[1].at = "auth"; }));
  await page.goto(app.url);
  await expect(node(page, "user")).toBeVisible();
  await expect(page.getByRole("button", { name: "Play a story" })).toHaveCount(0);
});
