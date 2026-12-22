import { test, expect, myMap, node, tab } from "./flowlens";

test("Back and Forward retrace the way through the map", async ({ page, open }) => {
  const app = await open(myMap());
  await page.goto(app.url);
  await node(page, "voice-pipeline").click();
  await node(page, "transcribe-save").click();
  await expect(node(page, "openai")).toBeVisible();
  await tab(page, /quiz/i).click();
  await page.goBack();
  await expect(tab(page, /^map/i)).toHaveAttribute("aria-selected", "true");
  await expect(node(page, "openai")).toBeVisible();
  await page.goBack();
  await expect(node(page, "size-check")).toBeVisible();
  await page.goBack();
  await expect(node(page, "voice-pipeline")).toBeVisible();
  await page.goForward();
  await expect(node(page, "size-check")).toBeVisible();
});

test("Back closes a card, and closing it yourself leaves nothing behind", async ({ page, open }) => {
  const app = await open(myMap());
  await page.goto(app.url);
  const card = page.getByRole("complementary");
  await node(page, "voice-pipeline").click();
  await node(page, "size-check").click();
  await expect(card).toBeVisible();
  await page.goBack();
  await expect(card).toHaveCount(0);
  await expect(node(page, "size-check")).toBeVisible();
  await node(page, "size-check").click();
  await node(page, "record-screen").click();
  await card.getByRole("button", { name: "Close" }).click();
  await expect(card).toHaveCount(0);
  await page.goBack();
  await expect(node(page, "voice-pipeline")).toBeVisible();
});

test("a refresh stays where you were, and a place that is gone falls back", async ({ page, open }) => {
  const app = await open(myMap());
  await page.goto(`${app.url}/#map/voice-pipeline?size-check`);
  await expect(page.getByRole("complementary", { name: "About Size check" })).toBeVisible();
  await page.goto(`${app.url}/#gaps/no-such-part?nope`);
  await page.reload();
  await expect(node(page, "voice-pipeline")).toBeVisible();
});

test("the keyboard is enough to look around", async ({ page, open }) => {
  const app = await open(myMap());
  await page.goto(app.url);
  // The names fade in, and only then can the Tab key reach them.
  await expect(page.getByRole("button", { name: /^User, read about it/ })).toBeVisible();
  await page.keyboard.press("Tab");
  const focused = () => page.evaluate(() => document.activeElement?.closest<HTMLElement>("[data-node]")?.dataset.node);
  const been = new Set([await focused()]);
  for (const key of ["ArrowDown", "ArrowRight", "ArrowUp", "ArrowLeft", "ArrowDown", "ArrowLeft"]) { await page.keyboard.press(key); been.add(await focused()); }
  expect(been.size).toBeGreaterThan(2);
  expect(been).not.toContain(undefined);

  await page.getByRole("button", { name: /^Voice pipeline, go inside/ }).focus();
  await page.keyboard.press("Enter");
  await expect(node(page, "size-check")).toBeVisible();
  await expect.poll(focused).toMatch(/record-screen|size-check|transcribe-save|show-note/);
  await page.keyboard.press("Escape");
  await expect.poll(focused).toBe("voice-pipeline");

  await tab(page, /^map/i).focus();
  await page.keyboard.press("ArrowRight");
  await expect(tab(page, /quiz/i)).toBeFocused();
  await expect(tab(page, /quiz/i)).toHaveAttribute("aria-selected", "true");
});

test("hard words can be clicked to read what they mean", async ({ page, open }) => {
  const app = await open(myMap());
  await page.goto(`${app.url}/#map?auth`);
  const card = page.getByRole("complementary", { name: "About Sign-in" });
  await card.getByRole("button", { name: "session cookie" }).first().click();
  await expect(card).toContainText("A small note the browser keeps");
  await card.getByRole("button", { name: "session cookie" }).first().click();
  await expect(card).not.toContainText("A small note the browser keeps");
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true });
  test("nothing sticks out, and the parts stay clear of the panels", async ({ page, open }) => {
    const app = await open(myMap());
    await page.goto(app.url);
    await expect(node(page, "user")).toBeVisible();
    const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll(".top > *, .caption, .tale, .side > *")].every((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; }));
    expect(await fits()).toBe(true);
    await page.getByRole("button", { name: "Play a story" }).tap();
    await page.getByRole("button", { name: /Someone records a note/ }).tap();
    await expect(page.getByRole("region", { name: /^Story:/ })).toBeVisible();
    expect(await fits()).toBe(true);
    await page.getByRole("button", { name: "Close the story" }).tap();
    await tab(page, /quiz/i).tap();
    await expect(page.getByRole("complementary", { name: "Quiz" })).toBeVisible();
    expect(await fits()).toBe(true);
  });
});
