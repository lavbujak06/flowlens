import { test, expect, myMap, node } from "./flowlens";

test("a half-written file keeps the last good map on screen", async ({ page, open }) => {
  const app = await open(myMap());
  await page.goto(app.url);
  await expect(page.getByText("my-shop")).toBeVisible();

  app.write('{"half":');
  await expect(page.getByRole("alert")).toContainText("Waiting for a valid flow.json");
  await expect(page.getByText("my-shop")).toBeVisible();
  await expect(page.getByText("VoiceNotes")).toHaveCount(0);

  app.write(myMap((d) => { d.children[0].label = "Shopper"; }));
  await expect(node(page, "user")).toContainText("Shopper");
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("a map with broken structure keeps the last good map on screen", async ({ page, open }) => {
  const app = await open(myMap());
  await page.goto(app.url);
  await expect(page.getByText("my-shop")).toBeVisible();
  app.write(myMap((d) => { d.edges[0].to = "ghost"; }));
  await expect(page.getByRole("alert")).toContainText("has errors");
  await expect(page.getByText("my-shop")).toBeVisible();
});

test("opening the page while the file is unreadable shows a waiting message, never the example", async ({ page, open }) => {
  const app = await open(myMap());
  app.write("");
  await page.goto(app.url);
  await expect(page.getByRole("alert")).toContainText("Waiting for a valid flow.json");
  await expect(page.getByText("VoiceNotes")).toHaveCount(0);
  app.write(myMap());
  await expect(page.getByText("my-shop")).toBeVisible();
});

test("the example is not part of the shipped viewer", async ({ request, open }) => {
  const app = await open(myMap());
  const html = await (await request.get(app.url)).text();
  const scripts = [...html.matchAll(/src="([^"]+\.js)"/g)].map((m) => m[1]!);
  expect(scripts.length).toBeGreaterThan(0);
  for (const src of scripts) expect(await (await request.get(new URL(src, app.url).href)).text()).not.toContain("VoiceNotes");
  expect(await (await request.get(`${app.url}/mock/voice-notes.flow.json`)).text()).not.toContain("VoiceNotes");
});

test("a map that only needs better content still opens", async ({ page, open }) => {
  const app = await open(myMap((d) => { d.edges = []; }));
  await page.goto(app.url);
  await expect(node(page, "user")).toBeVisible();
});

test("zooming still works when a remade map no longer has the level you were in", async ({ page, open }) => {
  const zoomInto = async (id: string) => {
    await node(page, id).click();
    await page.getByRole("button", { name: /zoom in to see inside/i }).click();
  };
  const app = await open(myMap());
  await page.goto(app.url);
  await zoomInto("voice-pipeline");
  await expect(node(page, "size-check")).toBeVisible();
  const smaller = myMap((d) => {
    const part = d.children.find((c: any) => c.id === "voice-pipeline");
    part.id = "sound-pipeline";
    const text = JSON.stringify([d.edges, d.quiz]).replaceAll("voice-pipeline", "sound-pipeline");
    [d.edges, d.quiz] = JSON.parse(text);
  });
  app.write(smaller);
  await zoomInto("sound-pipeline");
  await expect(node(page, "size-check")).toBeVisible();
});
