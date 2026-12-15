import { test, expect } from "@playwright/test";
import { assessment } from "../src/fixtures.js";
test("preview casebook, comparison, correction and responsive screenshots", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1050 });
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  await expect(
    page.getByRole("heading", { name: /A fresh start/ }),
  ).toBeVisible();
  await page.screenshot({ path: "artifacts/desktop.png", fullPage: true });
  await page.getByRole("button", { name: /Run assessment/ }).click();
  await expect(
    page.getByRole("heading", { name: "Before a label, ask about pain." }),
  ).toBeVisible();
  await expect(page.getByText("correction:leo:vet-001")).toBeVisible();
  await page.screenshot({
    path: "artifacts/desktop-assessed.png",
    fullPage: true,
  });
  for (const name of ["Tofu", "Dunkin", "Leo", "Sora"]) {
    await page
      .getByRole("button", { name: new RegExp(`CASE / .*${name}`) })
      .click();
    await expect(page.locator(".portrait-caption h2")).toContainText(name);
  }
  await page.getByRole("switch").click();
  await expect(page.getByRole("switch")).toHaveAttribute(
    "aria-checked",
    "false",
  );
  await page.getByRole("button", { name: "Run memory OFF only" }).click();
  await expect(
    page.locator(".future").first().getByText("ILLUSTRATIVE FIXTURE"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Add a human correction" }).click();
  for (const [label, value] of [
    ["What should the agent know?", "Dental pain identified by veterinarian"],
    ["Evidence source", "vet-001"],
    ["Applies when", "Meal-related growling"],
    ["Does not apply when", "Do not infer a diagnosis"],
  ])
    await page.getByLabel(label, { exact: true }).fill(value);
  await page.getByRole("button", { name: "Record preview correction" }).click();
  await expect(page.getByRole("status")).toContainText("not sent or persisted");
  await page
    .getByRole("button", { name: "Why were you built this way?" })
    .click();
  await expect(
    page.getByText("PREVIEW EXPLANATION · NOT CHECKPOINT RECALL"),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
  await page.screenshot({ path: "artifacts/mobile.png", fullPage: true });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
test("live API contracts, correction persistence request, recall, and no silent fallback", async ({
  page,
}) => {
  const calls = [];
  await page.route("http://127.0.0.1:8000/**", async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    calls.push({ path, body: req.postDataJSON() });
    let data = { status: "ok" };
    if (path === "/dogs") data = [{ id: "sora", name: "Sora" }];
    if (path === "/compare")
      data = {
        dog_id: "sora",
        without_memory: {
          ...assessment("sora", false),
          summary: "Backend baseline",
        },
        with_memory: {
          ...assessment("sora", true),
          summary: "Backend memory result",
        },
      };
    if (path === "/assess")
      data = { ...assessment("sora", true), summary: "Backend single result" };
    if (path === "/why")
      data = {
        checkpoint: "test-checkpoint",
        explanation: "Backend test response",
      };
    await route.fulfill({ json: data });
  });
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Backend connected" }),
  ).toBeVisible();
  await page.getByLabel("Data source").selectOption("live");
  await page
    .getByRole("button", { name: "Run assessment", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Backend memory result" }),
  ).toBeVisible();
  expect(calls.find((c) => c.path === "/compare").body).toEqual({
    dog_id: "sora",
  });
  await page.getByRole("button", { name: "Run memory ON only" }).click();
  await expect(
    page.getByRole("heading", { name: "Backend single result" }),
  ).toBeVisible();
  expect(calls.find((c) => c.path === "/assess").body).toEqual({
    dog_id: "sora",
    memory_enabled: true,
  });
  await page.getByRole("button", { name: "Add a human correction" }).click();
  for (const [label, value] of [
    ["What should the agent know?", "Vet correction"],
    ["Evidence source", "vet report"],
    ["Applies when", "meal pain"],
    ["Does not apply when", "different diagnosis"],
  ])
    await page.getByLabel(label, { exact: true }).fill(value);
  await page.getByRole("button", { name: "Submit human correction" }).click();
  await expect(page.getByRole("status")).toContainText(
    "submitted to the backend",
  );
  expect(calls.find((c) => c.path === "/corrections").body.dog_id).toBe("sora");
  await page
    .getByRole("button", { name: "Why were you built this way?" })
    .click();
  await expect(page.locator("pre")).toContainText("test-checkpoint");
  await page.keyboard.press("Escape");
  await page.route("http://127.0.0.1:8000/compare", (route) =>
    route.fulfill({ status: 503, json: { error: "unavailable" } }),
  );
  await page
    .getByRole("button", { name: "Run assessment", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText(
    "No preview result was substituted",
  );
  await expect(page.getByText("ILLUSTRATIVE FIXTURE")).toHaveCount(0);
});
