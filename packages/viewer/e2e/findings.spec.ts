import { test, expect, myMap, node, tab } from "./flowlens";

const twoFindings = () => myMap((d) => {
  const [v] = d.vulnerabilities;
  d.vulnerabilities = [
    { ...v, id: "sure", title: "Proven problem", confidence: "high" },
    { ...v, id: "unsure", title: "Open question", confidence: "medium" },
  ];
});

test("an empty list says whether anybody looked", async ({ page, open }) => {
  const app = await open(myMap((d) => { d.vulnerabilities = []; delete d.securityChecked; }));
  await page.goto(app.url);
  await tab(page, /vulnerabilities/i).click();
  await expect(page.getByRole("heading", { name: "Security has not been checked" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Copy /flowlens:security" })).toBeVisible();
  app.write(myMap((d) => { d.vulnerabilities = []; d.securityChecked = "2026-12-22"; }));
  await expect(page.getByRole("heading", { name: "No real issues found" })).toBeVisible();
  await expect(page.getByText("Last checked on 22 December")).toBeVisible();
});

test("each finding says whether it is confirmed", async ({ page, open }) => {
  const app = await open(twoFindings());
  await page.goto(app.url);
  await tab(page, /vulnerabilities/i).click();
  await expect(page.getByRole("article").filter({ hasText: "Proven problem" })).toContainText("Confirmed");
  await expect(page.getByRole("article").filter({ hasText: "Open question" })).toContainText("Needs checking");
});

test("the side panel names a part's findings and leads to the details", async ({ page, open }) => {
  const app = await open(twoFindings());
  await page.goto(app.url);
  await tab(page, /vulnerabilities/i).click();
  await page.getByRole("button", { name: /show on the map/i }).first().click();
  const findings = page.getByRole("region", { name: "Security findings" });
  await expect(findings).toContainText("Proven problem (Confirmed)");
  await expect(findings).toContainText("Open question (Needs checking)");
  await findings.getByRole("button", { name: /proven problem/i }).click();
  await expect(page.getByRole("article")).toHaveCount(2);
});

test("a part with findings deeper inside says so, and a clean part says nothing", async ({ page, open }) => {
  const app = await open(twoFindings());
  await page.goto(app.url);
  await node(page, "voice-pipeline").hover();
  await page.getByRole("button", { name: "About Voice pipeline" }).click();
  await expect(page.getByRole("region", { name: "Security findings" })).toContainText("2 security findings inside this part");
  await node(page, "user").click();
  await expect(page.getByRole("complementary", { name: "About User" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Security findings" })).toHaveCount(0);
});
