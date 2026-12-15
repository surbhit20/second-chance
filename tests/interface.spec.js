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
    if (path === "/corrections") data = { stored: true };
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
  await expect(page.getByRole("status")).toContainText("Saved to memory");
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

test("slow correction shows elapsed time and requires stored true", async ({
  page,
}) => {
  await page.clock.install();
  let pending;
  await page.route("http://127.0.0.1:8000/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/corrections") {
      pending = route;
      return;
    }
    await route.fulfill({ json: path === "/dogs" ? [] : { status: "ok" } });
  });
  await page.goto("/");
  await page.getByLabel("Data source").selectOption("live");
  await page.getByRole("button", { name: "Add a human correction" }).click();
  for (const label of [
    "What should the agent know?",
    "Evidence source",
    "Applies when",
    "Does not apply when",
  ])
    await page
      .getByLabel(label, { exact: true })
      .fill("Test correction evidence");
  await page.getByRole("button", { name: "Submit human correction" }).click();
  await expect.poll(() => Boolean(pending)).toBe(true);
  await expect(
    page.getByRole("button", { name: "Saving to memory · 0s" }),
  ).toBeDisabled();
  await page.clock.runFor(61000);
  await expect(
    page.getByRole("button", { name: "Saving to memory · 61s" }),
  ).toBeDisabled();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(
    page.getByText("Saved to memory.", { exact: false }),
  ).toHaveCount(0);
  await pending.fulfill({ json: { stored: false } });
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "did not confirm stored: true",
  );
  await expect(
    page.getByRole("textbox", {
      name: "What should the agent know?",
      exact: true,
    }),
  ).toHaveValue("Test correction evidence");
  pending = null;
  await page.getByRole("button", { name: "Submit human correction" }).click();
  await expect.poll(() => Boolean(pending)).toBe(true);
  await page.clock.runFor(119000);
  await expect(
    page.getByRole("button", { name: "Saving to memory · 119s" }),
  ).toBeDisabled();
  await pending.fulfill({ json: { stored: true } });
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("status")).toContainText("Saved to memory");
});
