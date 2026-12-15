import { test, expect } from "@playwright/test";
const liveDogs = [
  {
    id: "tofu",
    name: "Tofu",
    story: "Returned after adoption.",
    observations: "Guarded food around a toddler.",
  },
  {
    id: "dunkin",
    name: "Dunkin",
    story: "Family with toddler interested.",
    observations: "Stiffens over bowl.",
  },
  {
    id: "leo",
    name: "Leo",
    story: "Waiting for adoption.",
    observations: "Growls while eating.",
  },
  {
    id: "sora",
    name: "Sora",
    story: "Live Sora story.",
    observations: "Live Sora observations.",
  },
];
const backendAssessment = (memory) => ({
  summary: memory ? "Backend memory result" : "Backend baseline",
  risks: ["Backend risk"],
  possible_causes: ["Backend possible cause"],
  next_steps: ["Backend next step"],
  recalled_cases: memory
    ? [
        {
          dog: "Leo",
          lesson: "Backend lesson, copied as returned.",
          why_relevant: "Both growl while eating.",
        },
      ]
    : [],
});
async function fillCorrection(page) {
  await page.getByRole("button", { name: "Add a human correction" }).click();
  await page
    .getByRole("textbox", { name: "What should the agent know?", exact: true })
    .fill("Human-confirmed correction");
}
test("preview casebook, fixtures, responsive screenshots and unavailable recall", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1050 });
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: "artifacts/desktop.png", fullPage: true });
  await page
    .getByRole("button", { name: "Run assessment", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Before a label, ask about pain." }),
  ).toBeVisible();
  await page.locator(".evidence-content summary").click();
  await expect(
    page.getByText("SOURCE ID NOT PROVIDED", { exact: false }),
  ).toBeVisible();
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
  await fillCorrection(page);
  await page.getByRole("button", { name: "Record preview correction" }).click();
  await expect(page.getByRole("status")).toContainText("not sent or persisted");
  await page
    .getByRole("button", { name: "Why were you built this way?" })
    .click();
  await expect(page.getByText("CHECKPOINT RECALL UNAVAILABLE")).toBeVisible();
  await page.keyboard.press("Escape");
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
test("backend contract: sequential assessment calls, live profiles, correction, no invented metadata", async ({
  page,
}) => {
  const calls = [];
  let pendingBaseline;
  let failMemory = false;
  await page.route("http://127.0.0.1:8000/**", async (route) => {
    const req = route.request(),
      path = new URL(req.url()).pathname,
      body = req.postDataJSON();
    calls.push({ path, body });
    if (path === "/health")
      return route.fulfill({ json: { status: "ok", memory_count: 7 } });
    if (path === "/dogs") return route.fulfill({ json: liveDogs });
    if (path === "/corrections")
      return route.fulfill({
        json: { saved: true, lesson: "Backend stored lesson." },
      });
    if (path === "/assess") {
      if (!body.use_memory) {
        pendingBaseline = route;
        return;
      }
      return failMemory
        ? route.fulfill({ status: 503, json: { error: "unavailable" } })
        : route.fulfill({ json: backendAssessment(true) });
    }
    throw new Error(`Unexpected API: ${path}`);
  });
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Backend connected · 7 memories" }),
  ).toBeVisible();
  await page.getByLabel("Data source").selectOption("live");
  await expect(page.getByText("Live Sora story.")).toBeVisible();
  await expect(page.getByText("Live Sora observations.")).toBeVisible();
  await expect(page.getByText("BACKEND CASE", { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "Run assessment", exact: true })
    .click();
  await expect.poll(() => Boolean(pendingBaseline)).toBe(true);
  expect(calls.filter((c) => c.path === "/assess").map((c) => c.body)).toEqual([
    { dog_id: "sora", use_memory: false },
  ]);
  await pendingBaseline.fulfill({ json: backendAssessment(false) });
  await expect(
    page.getByRole("heading", { name: "Backend memory result" }),
  ).toBeVisible();
  expect(calls.filter((c) => c.path === "/assess").map((c) => c.body)).toEqual([
    { dog_id: "sora", use_memory: false },
    { dog_id: "sora", use_memory: true },
  ]);
  await expect(
    page.getByText("Backend possible cause", { exact: true }),
  ).toHaveCount(2);
  await page.locator(".evidence-content summary").click();
  await expect(
    page.getByText("Backend lesson, copied as returned."),
  ).toBeVisible();
  await expect(
    page.getByText("Why relevant: Both growl while eating."),
  ).toBeVisible();
  await expect(page.locator(".result-meta").first()).toContainText(
    "Source identifiers are not provided",
  );
  await expect(page.getByText("undefined", { exact: false })).toHaveCount(0);
  await page.getByRole("button", { name: "Run memory ON only" }).click();
  await expect(
    page.getByRole("heading", { name: "Backend memory result" }),
  ).toBeVisible();
  await fillCorrection(page);
  await page.getByRole("button", { name: "Submit human correction" }).click();
  await expect(page.getByRole("status")).toContainText(
    "Saved to memory. Lesson: Backend stored lesson.",
  );
  expect(calls.find((c) => c.path === "/corrections").body).toEqual({
    dog_id: "sora",
    correction: "Human-confirmed correction",
  });
  await page
    .getByRole("button", { name: "Why were you built this way?" })
    .click();
  await expect(page.getByText("CHECKPOINT RECALL UNAVAILABLE")).toBeVisible();
  expect(calls.some((c) => c.path === "/why")).toBe(false);
  await page.keyboard.press("Escape");
  failMemory = true;
  pendingBaseline = null;
  await page
    .getByRole("button", { name: "Run assessment", exact: true })
    .click();
  await expect.poll(() => Boolean(pendingBaseline)).toBe(true);
  await pendingBaseline.fulfill({ json: backendAssessment(false) });
  await expect(page.getByRole("alert")).toContainText(
    "No preview result was substituted",
  );
  await expect(
    page.getByRole("heading", { name: "Backend baseline" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Backend memory result" }),
  ).toHaveCount(0);
  await expect(page.getByText("ILLUSTRATIVE FIXTURE")).toHaveCount(0);
});
test("slow correction requires saved true and preserves unconfirmed input", async ({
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
    await route.fulfill({
      json: path === "/dogs" ? liveDogs : { status: "ok", memory_count: 0 },
    });
  });
  await page.goto("/");
  await page.getByLabel("Data source").selectOption("live");
  await fillCorrection(page);
  await page.getByRole("button", { name: "Submit human correction" }).click();
  await expect.poll(() => Boolean(pending)).toBe(true);
  await page.clock.runFor(61000);
  await expect(
    page.getByRole("button", { name: "Saving to memory · 61s" }),
  ).toBeDisabled();
  await expect(
    page.getByText("Saved to memory.", { exact: false }),
  ).toHaveCount(0);
  await pending.fulfill({ json: { saved: false, lesson: "" } });
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "did not confirm saved: true",
  );
  await expect(
    page.getByRole("textbox", {
      name: "What should the agent know?",
      exact: true,
    }),
  ).toHaveValue("Human-confirmed correction");
  pending = null;
  await page.getByRole("button", { name: "Submit human correction" }).click();
  await expect.poll(() => Boolean(pending)).toBe(true);
  await page.clock.runFor(119000);
  await expect(
    page.getByRole("button", { name: "Saving to memory · 119s" }),
  ).toBeDisabled();
  await pending.fulfill({
    json: { saved: true, lesson: "Confirmed backend lesson" },
  });
  await expect(page.getByRole("status")).toContainText(
    "Saved to memory. Lesson: Confirmed backend lesson",
  );
});
test("failed live profile loading disables assessments without fixture fallback", async ({
  page,
}) => {
  await page.route("http://127.0.0.1:8000/**", (r) =>
    r.fulfill({ status: 503, json: { error: "offline" } }),
  );
  await page.goto("/");
  await page.getByLabel("Data source").selectOption("live");
  await expect(page.getByRole("alert")).toContainText(
    "Live assessments are disabled",
  );
  await expect(
    page.getByRole("button", { name: "Run assessment", exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Run memory ON only" }),
  ).toBeDisabled();
  await expect(page.getByText("LIVE CASE UNAVAILABLE")).toBeVisible();
});
