import type { Page } from "@playwright/test";
import { test, expect, myMap, tab } from "./flowlens";

const quiz = (page: Page) => page.getByRole("complementary", { name: "Quiz" });
const verdict = (page: Page) => quiz(page).getByRole("status");
const option = (page: Page, text: string) => quiz(page).getByRole("button", { name: text });

async function answerFirstQuestion(page: Page, url: string) {
  await page.goto(url);
  await tab(page, /quiz/i).click();
  await option(page, "To the voice pipeline").click();
  await expect(verdict(page)).toContainText("Correct");
}

test("an answer survives a page refresh", async ({ page, open }) => {
  const app = await open(myMap());
  await answerFirstQuestion(page, app.url);
  await page.reload();
  await tab(page, /quiz/i).click();
  await expect(verdict(page)).toContainText("Correct");
});

test("a new question starts unanswered, even with the same id on the same day", async ({ page, open }) => {
  const app = await open(myMap());
  await answerFirstQuestion(page, app.url);
  app.write(myMap((d) => { d.quiz[0].prompt = "Which part turns speech into text?"; }));
  await expect(quiz(page)).toContainText("Which part turns speech into text?");
  await expect(verdict(page)).toHaveCount(0);
  await expect(quiz(page)).toContainText("Whole map: 0 of");
});

test("an unchanged question keeps its answer when the map is remade another day", async ({ page, open }) => {
  const app = await open(myMap());
  await answerFirstQuestion(page, app.url);
  app.write(myMap((d) => { d.generatedAt = "2030-01-01"; d.title = "Remade"; }));
  await expect(quiz(page)).toContainText("Remade");
  await expect(verdict(page)).toContainText("Correct");
});

test("options are mixed, so the file's order does not give the answer away, and stay put", async ({ page, open }) => {
  // Every right answer is first in the file.
  const app = await open(myMap((d) => {
    const walk = (s: any) => {
      for (const q of s.quiz ?? []) q.options.sort((a: any, b: any) => Number(b.id === q.answerId) - Number(a.id === q.answerId));
      (s.children ?? []).forEach(walk);
    };
    walk(d);
    const [q] = d.quiz;
    d.quiz = [1, 2, 3, 4, 5].map((n) => ({ ...q, id: `q-${n}`, prompt: `${q.prompt} (${n})` }));
  }));
  await page.goto(app.url);
  await tab(page, /quiz/i).click();
  const order = async () => {
    const positions: number[] = [];
    for (let n = 1; n <= 5; n++) {
      await quiz(page).getByRole("button", { name: `Question ${n}` }).click();
      await expect(quiz(page)).toContainText(`(${n})`);
      const texts = await quiz(page).locator("button.glass").allInnerTexts();
      positions.push(texts.findIndex((t) => t.includes("To the voice pipeline")));
    }
    return positions;
  };
  const first = await order();
  expect(first).not.toContain(-1);
  expect(new Set(first).size).toBeGreaterThan(1);
  await page.reload();
  await tab(page, /quiz/i).click();
  expect(await order()).toEqual(first);
});
