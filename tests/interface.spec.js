import { test, expect } from "@playwright/test";
test.beforeEach(async ({ page }) => {
  page.on("pageerror", (error) => {
    throw error;
  });
});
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
  next_steps: [
    "Shared staff review",
    memory ? "Backend memory next step" : "Backend baseline next step",
  ],
  recalled_cases: memory
    ? [
        {
          dog: "Leo",
          source_id: "TEST-FN-002",
          lesson: "Backend lesson, copied as returned.",
          why_relevant: "Both growl while eating.",
        },
        {
          dog: "Leo",
          source_id: "TEST-COR-001",
          lesson: "Second lesson from its own source.",
          why_relevant: "A separate source returned for the same animal.",
        },
      ]
    : [],
});
const checkpointReply = {
  question: "Backend checkpoint question?",
  answer: "Backend checkpoint answer.",
  source_id: "entire:TEST-CHECKPOINT",
  checkpoint_id: "TEST-CHECKPOINT",
  commit: "test-commit-from-api",
  evidence:
    "Contract-test evidence returned by the API.\nSecond source line, preserved exactly.",
};
async function fillCorrection(page) {
  await page.getByRole("button", { name: "Record a new finding" }).click();
  await page
    .getByRole("textbox", { name: "What should the agent know?", exact: true })
    .fill("Human-confirmed correction");
}
test("preview casebook, fixtures, responsive screenshots and unavailable recall", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.getByLabel("Data source").selectOption("preview");
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(350);
  await expect(page.locator(".dossier")).not.toContainText(
    /dental|Leo|3 years|Golden retriever/i,
  );
  await page.screenshot({ path: "artifacts/desktop.png", fullPage: true });
  await page.screenshot({ path: "artifacts/desktop-1440.png" });
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.screenshot({ path: "artifacts/desktop-1920.png" });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page
    .getByRole("button", {
      name: "Compare with and without memory",
      exact: true,
    })
    .click();
  await expect(
    page.getByRole("heading", { name: "Before a label, ask about pain." }),
  ).toBeVisible();
  if (
    !(await page
      .locator(".evidence-entry")
      .first()
      .evaluate((el) => el.open))
  )
    await page.locator(".evidence-content summary").first().click();
  await expect(
    page.getByText("No source identifier. Illustrative fixture.", {
      exact: true,
    }),
  ).toBeVisible();
  await page.screenshot({
    path: "artifacts/desktop-assessed.png",
    fullPage: true,
  });
  for (const name of ["Tofu", "Dunkin", "Leo", "Sophie"]) {
    await page
      .getByRole("button", { name: new RegExp(`Case .*${name}`) })
      .click();
    await expect(page.locator(".identity h2")).toContainText(name);
  }
  await fillCorrection(page);
  await page.waitForTimeout(300);
  await page.screenshot({ path: "artifacts/correction-preview.png" });
  await page.getByRole("button", { name: "Record preview correction" }).click();
  await expect(page.getByRole("status")).toContainText("not sent or persisted");
  await page
    .getByRole("button", { name: "Why were you built this way?" })
    .click();
  await expect(
    page.getByText("Checkpoint recall unavailable in preview"),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("about:blank");
  await page.goto("/");
  await page.getByLabel("Data source").selectOption("preview");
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
        json: {
          saved: true,
          lesson: "Backend stored lesson.",
          source_id: "TEST-COR-002",
        },
      });
    if (path === "/why") return route.fulfill({ json: checkpointReply });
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
  await page.getByLabel("Data source").selectOption("preview");
  await expect(
    page.getByRole("button", { name: "Backend connected · 7 memories" }),
  ).toBeVisible();
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.locator(".memory-connection")).toHaveCount(0);
  await page.getByLabel("Data source").selectOption("live");
  await expect(page.getByText("Live Sophie story.")).toBeVisible();
  await expect(
    page.locator(".observation").getByText("Live Sophie observations."),
  ).toBeVisible();
  await expect(page.getByText(/Case 04 \/ Backend record/)).toBeVisible();
  await page
    .getByRole("button", {
      name: "Compare with and without memory",
      exact: true,
    })
    .click();
  await expect.poll(() => Boolean(pendingBaseline)).toBe(true);
  expect(calls.filter((c) => c.path === "/assess").map((c) => c.body)).toEqual([
    { dog_id: "sora", use_memory: false, location: null },
  ]);
  await pendingBaseline.fulfill({ json: backendAssessment(false) });
  await expect(
    page.getByRole("heading", { name: "Backend memory result" }),
  ).toBeVisible();
  expect(calls.filter((c) => c.path === "/assess").map((c) => c.body)).toEqual([
    { dog_id: "sora", use_memory: false, location: null },
    { dog_id: "sora", use_memory: true, location: null },
  ]);
  await expect(
    page.getByText("Backend possible cause", { exact: true }),
  ).toHaveCount(2);
  await expect(page.locator('[data-case="leo"]')).toHaveClass(
    /recalled-source/,
  );
  await expect(page.locator(".memory-connection path")).toHaveCount(1);
  await page.getByRole("button", { name: "Different wording" }).click();
  await expect(
    page.getByText("Shared staff review", { exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByText("Backend memory next step", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "All findings" }).click();
  await expect(
    page.getByText("Shared staff review", { exact: true }),
  ).toHaveCount(2);
  if (
    !(await page
      .locator(".evidence-entry")
      .first()
      .evaluate((el) => el.open))
  )
    await page.locator(".evidence-content summary").first().click();
  await expect(
    page
      .locator(".evidence-body")
      .getByText("Backend lesson, copied as returned."),
  ).toBeVisible();
  await expect(page.getByText("Both growl while eating.")).toBeVisible();
  await expect(page.locator(".result-meta").last()).toContainText(
    "Source identifiers are shown",
  );
  await expect(page.locator(".evidence-entry")).toHaveCount(2);
  await expect(
    page.locator(".evidence-entry").nth(0).locator("summary"),
  ).toContainText("TEST-FN-002");
  await expect(
    page.locator(".evidence-entry").nth(1).locator("summary"),
  ).toContainText("TEST-COR-001");
  if (
    !(await page
      .locator(".evidence-entry")
      .nth(1)
      .evaluate((el) => el.open))
  )
    await page.locator(".evidence-entry").nth(1).locator("summary").click();
  await expect(page.locator(".evidence-entry").nth(1)).toContainText(
    "Second lesson from its own source.",
  );
  await expect(page.locator('[data-case="leo"]')).toContainText(
    "TEST-FN-002 · TEST-COR-001",
  );
  // This screenshot is explicitly labeled: API replies in this test are simulated.
  await page.evaluate(() => {
    const label = document.createElement("div");
    label.id = "contract-test-label";
    label.textContent =
      "API CONTRACT TEST — SIMULATED BACKEND RESPONSE. NOT LIVE COGNEE RETRIEVAL.";
    label.style.cssText =
      "position:relative;background:#202020;color:#fff;padding:10px 20px;font:12px Arial;z-index:1000";
    document.body.append(label);
  });
  await page.waitForTimeout(900);
  await page.screenshot({
    path: "artifacts/recall-contract-test.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Present", exact: true }).click();
  await page.screenshot({
    path: "artifacts/presentation-contract-test.png",
    fullPage: true,
  });
  await page
    .getByRole("button", { name: "Exit presentation", exact: true })
    .click();
  await page.evaluate(() =>
    document.getElementById("contract-test-label").remove(),
  );
  await expect(page.getByText("undefined", { exact: false })).toHaveCount(0);
  await page.getByRole("button", { name: "Assess animal" }).click();
  await expect(
    page.getByRole("heading", { name: "Backend memory result" }),
  ).toBeVisible();
  await fillCorrection(page);
  await page.getByRole("button", { name: "Submit human correction" }).click();
  await expect(page.getByRole("status")).toContainText(
    "Saved to memory. Lesson: Backend stored lesson.",
  );
  await expect(page.locator(".saved-entry")).toContainText(
    "Human-confirmed correction",
  );
  await expect(page.locator(".saved-entry")).toContainText(
    "Live Sora observations.",
  );
  await expect(page.locator(".saved-entry")).toContainText(
    "Backend stored lesson.",
  );
  await expect(page.locator(".saved-entry")).toContainText("TEST-COR-002");
  expect(calls.find((c) => c.path === "/corrections").body).toEqual({
    dog_id: "sora",
    correction: "Human-confirmed correction",
  });
  await page
    .getByRole("button", { name: "Why were you built this way?" })
    .click();
  await expect(page.getByRole("dialog")).toContainText(checkpointReply.answer);
  await expect(page.getByRole("dialog")).toContainText(
    checkpointReply.checkpoint_id,
  );
  await expect(page.getByRole("dialog")).toContainText(checkpointReply.commit);
  await page
    .getByRole("dialog")
    .locator(".checkpoint-evidence summary")
    .click();
  await expect(page.getByRole("dialog").locator("pre")).toHaveText(
    checkpointReply.evidence,
  );
  expect(calls.some((c) => c.path === "/why")).toBe(true);
  await page.keyboard.press("Escape");
  failMemory = true;
  pendingBaseline = null;
  await page
    .getByRole("button", {
      name: "Compare with and without memory",
      exact: true,
    })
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
  await page.getByLabel("Data source").selectOption("preview");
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
    json: {
      saved: true,
      lesson: "Confirmed backend lesson",
      source_id: "TEST-COR-003",
    },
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
  await page.getByLabel("Data source").selectOption("preview");
  await page.getByLabel("Data source").selectOption("live");
  await expect(page.getByRole("alert")).toContainText(
    "Live assessments are disabled",
  );
  await expect(
    page.getByRole("button", {
      name: "Compare with and without memory",
      exact: true,
    }),
  ).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Assess animal" }),
  ).toBeDisabled();
  await expect(page.getByText(/Live case unavailable/)).toBeVisible();
});

test("presentation, keyboard navigation, memory switch and reduced motion", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Data source").selectOption("preview");
  await expect(page.locator(".identity h2")).toContainText("Sophie");
  await page.getByRole("button", { name: "Present", exact: true }).click();
  await expect(page.locator(".app-shell")).toHaveClass(/presenting/);
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator(".identity h2")).toContainText("Leo");
  await page.keyboard.press("1");
  await expect(page.locator(".identity h2")).toContainText("Tofu");
  await page.keyboard.press("Escape");
  await expect(page.locator(".app-shell")).not.toHaveClass(/presenting/);
  await page.keyboard.press("4");
  await expect(page.locator(".identity h2")).toContainText("Sophie");
  await page.getByRole("button", { name: "Assess animal" }).click();
  await expect(page.locator(".future").first()).toContainText(
    "Illustrative fixture",
  );
  await expect(page.locator(".future")).toHaveCount(1);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.getByRole("button", { name: "Case 03: Leo" }).click();
  expect(
    await page
      .locator(".dossier")
      .evaluate((el) => getComputedStyle(el).animationName),
  ).toBe("none");
  await fillCorrection(page);
  await expect(page.getByRole("dialog")).toContainText("Growls while eating.");
  await page
    .getByRole("dialog")
    .getByRole("textbox")
    .fill("P is text, not a shortcut");
  await expect(page.locator(".app-shell")).not.toHaveClass(/presenting/);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("responsive geometry, first screen and mobile controls", async ({
  page,
}) => {
  for (const size of [
    { width: 1920, height: 1080 },
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(size);
    await page.goto("/");
    await page.getByLabel("Data source").selectOption("preview");
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(350);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    if (size.width > 700) {
      const bounds = await page.locator(".workspace-footer").boundingBox();
      expect(bounds.y + bounds.height).toBeLessThanOrEqual(size.height);
    }
    await page.getByRole("button", { name: "Case 01: Tofu" }).click();
    await expect(page.locator(".observation")).toContainText(
      "Guarded food around the toddler.",
    );
    await page
      .getByRole("button", {
        name: "Compare with and without memory",
        exact: true,
      })
      .click();
    await expect(page.locator(".assessment-summary")).toHaveCount(2);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    if (
      !(await page
        .locator(".evidence-entry")
        .first()
        .evaluate((el) => el.open))
    )
      await page.locator(".evidence-entry summary").click();
    await expect(page.locator(".evidence-body")).toBeVisible();
  }
});

test("checkpoint recall waits for the API, shows server failures, retries and rejects incomplete evidence", async ({
  page,
}) => {
  let pending;
  await page.route("http://127.0.0.1:8000/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/why") {
      pending = route;
      return;
    }
    await route.fulfill({
      json: path === "/dogs" ? liveDogs : { status: "ok", memory_count: 1 },
    });
  });
  await page.goto("/");
  await page.getByLabel("Data source").selectOption("preview");
  await page
    .getByRole("button", { name: "Why were you built this way?" })
    .click();
  await expect(page.getByRole("dialog")).toContainText(
    "Checkpoint recall unavailable in preview",
  );
  expect(pending).toBeUndefined();
  await page.keyboard.press("Escape");
  await page.getByLabel("Data source").selectOption("live");
  await page
    .getByRole("button", { name: "Why were you built this way?" })
    .click();
  await expect(page.getByRole("status")).toContainText(
    "Retrieving checkpoint evidence",
  );
  await expect(page.locator(".checkpoint-record")).toHaveCount(0);
  await expect.poll(() => Boolean(pending)).toBe(true);
  await pending.fulfill({
    status: 503,
    json: {
      detail: "The Entire checkpoint is not in memory. Run memory.py load.",
    },
  });
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "The Entire checkpoint is not in memory",
  );
  pending = null;
  await page.getByRole("button", { name: "Retry checkpoint recall" }).click();
  await expect.poll(() => Boolean(pending)).toBe(true);
  await pending.fulfill({ json: { answer: "Incomplete reply" } });
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "incomplete checkpoint evidence",
  );
  await expect(page.locator(".checkpoint-record")).toHaveCount(0);
  pending = null;
  await page.getByRole("button", { name: "Retry checkpoint recall" }).click();
  await expect.poll(() => Boolean(pending)).toBe(true);
  await pending.fulfill({ json: checkpointReply });
  for (const field of [
    "question",
    "answer",
    "source_id",
    "checkpoint_id",
    "commit",
  ])
    await expect(page.getByRole("dialog")).toContainText(
      checkpointReply[field],
    );
  await page.locator(".checkpoint-evidence summary").click();
  await expect(page.locator(".checkpoint-evidence pre")).toHaveText(
    checkpointReply.evidence,
  );
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page
      .getByRole("dialog")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
});

test("location is snapshotted identically for sequential comparison, single runs and presentation", async ({
  page,
}) => {
  const calls = [];
  let pendingBaseline;
  await page.route("http://127.0.0.1:8000/**", async (route) => {
    const req = route.request(),
      path = new URL(req.url()).pathname,
      body = req.postDataJSON();
    if (path === "/assess") {
      calls.push(body);
      if (!body.use_memory && !pendingBaseline) {
        pendingBaseline = route;
        return;
      }
      return route.fulfill({ json: backendAssessment(body.use_memory) });
    }
    return route.fulfill({
      json: path === "/dogs" ? liveDogs : { status: "ok", memory_count: 1 },
    });
  });
  await page.goto("/");
  await page.getByLabel("Data source").selectOption("preview");
  await page.getByLabel("Data source").selectOption("live");
  const input = page.getByRole("textbox", {
    name: "Where is this animal staying?",
    exact: true,
  });
  await expect(input).toHaveValue("");
  await expect(input).toHaveAttribute("placeholder", "e.g. Kennel 4");
  await expect(input).toHaveAttribute("maxlength", "100");
  await input.fill("Kennel 4");
  await page
    .getByRole("button", {
      name: "Compare with and without memory",
      exact: true,
    })
    .click();
  await expect.poll(() => Boolean(pendingBaseline)).toBe(true);
  await expect(input).toBeDisabled();
  expect(calls).toEqual([
    { dog_id: "sora", use_memory: false, location: "Kennel 4" },
  ]);
  await pendingBaseline.fulfill({ json: backendAssessment(false) });
  await expect(
    page.getByRole("heading", { name: "Backend memory result" }),
  ).toBeVisible();
  expect(calls).toEqual([
    { dog_id: "sora", use_memory: false, location: "Kennel 4" },
    { dog_id: "sora", use_memory: true, location: "Kennel 4" },
  ]);
  await expect(input).toBeEnabled();
  await input.fill("Courtyard / East wing — Room 12");
  await expect(page.locator(".assessment-summary")).toHaveCount(0);
  await page
    .getByRole("button", {
      name: "Compare with and without memory",
      exact: true,
    })
    .click();
  await expect(
    page.getByRole("heading", { name: "Backend memory result" }),
  ).toBeVisible();
  expect(calls.slice(-2)).toEqual([
    {
      dog_id: "sora",
      use_memory: false,
      location: "Courtyard / East wing — Room 12",
    },
    {
      dog_id: "sora",
      use_memory: true,
      location: "Courtyard / East wing — Room 12",
    },
  ]);
  await page.getByRole("button", { name: "Assess animal" }).click();
  await expect(
    page.getByRole("heading", { name: "Backend memory result" }),
  ).toBeVisible();
  expect(calls.at(-1)).toEqual({
    dog_id: "sora",
    use_memory: true,
    location: "Courtyard / East wing — Room 12",
  });
  await page.getByRole("button", { name: "Assess animal" }).click();
  await expect(
    page.getByRole("heading", { name: "Backend memory result" }),
  ).toBeVisible();
  expect(calls.at(-1)).toEqual({
    dog_id: "sora",
    use_memory: true,
    location: "Courtyard / East wing — Room 12",
  });
  await page.getByRole("button", { name: "Present", exact: true }).click();
  await expect(input).toBeVisible();
  await expect(input).toHaveValue("Courtyard / East wing — Room 12");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Case 03: Leo" }).click();
  await expect(input).toHaveValue("");
  await page.getByRole("button", { name: "Case 04: Sophie" }).click();
  await expect(input).toHaveValue("Courtyard / East wing — Room 12");
  await input.fill("");
  await page.getByRole("button", { name: "Assess animal" }).click();
  await expect(
    page.getByRole("heading", { name: "Backend memory result" }),
  ).toBeVisible();
  expect(calls.at(-1).location).toBeNull();
});

test("only actual returned sources mentioning the entered location receive prominent context", async ({
  page,
}) => {
  const place = "Exercise yard / Gate B";
  const lesson = `A previous incident at ${place} recorded damaged equipment. Repair status was not recorded.`;
  const relevance = `The assessment location is ${place}. Confirm current conditions with shelter staff.`;
  const source = "TEST-ENV-RECORDED";
  let suffix = "";
  await page.route("http://127.0.0.1:8000/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/assess") {
      const memory = route.request().postDataJSON().use_memory;
      return route.fulfill({
        json: {
          ...backendAssessment(memory),
          recalled_cases: memory
            ? [
                {
                  dog: "Leo",
                  source_id: source,
                  lesson: lesson.replaceAll(place, place + suffix),
                  why_relevant: relevance.replaceAll(place, place + suffix),
                },
              ]
            : [],
        },
      });
    }
    return route.fulfill({
      json: path === "/dogs" ? liveDogs : { status: "ok", memory_count: 1 },
    });
  });
  await page.goto("/");
  await page.getByLabel("Data source").selectOption("preview");
  await page.getByLabel("Data source").selectOption("live");
  await page
    .getByRole("textbox", {
      name: "Where is this animal staying?",
      exact: true,
    })
    .fill(place);
  await expect(page.locator(".location-source")).toHaveCount(0);
  await page
    .getByRole("button", {
      name: "Compare with and without memory",
      exact: true,
    })
    .click();
  await expect(page.locator(".location-source")).toHaveCount(1);
  await expect(page.locator(".location-source")).toContainText(lesson);
  await expect(page.locator(".location-source")).toContainText(relevance);
  await expect(page.locator(".location-source")).toContainText(source);
  await expect(
    page.locator(".future").first().locator(".location-source"),
  ).toHaveCount(0);
  await page
    .locator(".location-source")
    .getByRole("button", { name: "Why this case?" })
    .click();
  await expect(page.locator(".location-evidence")).toHaveAttribute("open", "");
  await expect(page.locator(".location-evidence .evidence-body")).toContainText(
    lesson,
  );
  await expect(page.locator(".location-evidence .evidence-body")).toContainText(
    source,
  );
  await page
    .getByRole("textbox", {
      name: "Where is this animal staying?",
      exact: true,
    })
    .fill("Different building");
  await expect(page.locator(".location-source")).toHaveCount(0);
  await page
    .getByRole("button", {
      name: "Compare with and without memory",
      exact: true,
    })
    .click();
  await expect(
    page.getByRole("heading", { name: "Backend memory result" }),
  ).toBeVisible();
  await expect(page.locator(".location-source")).toHaveCount(0);
  await expect(page.locator(".evidence-entry")).toHaveCount(1);
  suffix = "2";
  await page
    .getByRole("textbox", {
      name: "Where is this animal staying?",
      exact: true,
    })
    .fill(place);
  await page
    .getByRole("button", {
      name: "Compare with and without memory",
      exact: true,
    })
    .click();
  await expect(
    page.getByRole("heading", { name: "Backend memory result" }),
  ).toBeVisible();
  await expect(page.locator(".location-source")).toHaveCount(0);
  await page.getByLabel("Data source").selectOption("preview");
  await page
    .getByRole("button", {
      name: "Compare with and without memory",
      exact: true,
    })
    .click();
  await expect(page.locator(".location-source")).toHaveCount(0);
});

test("Sophie is a display alias only; sora requests, IDs and historical evidence stay verbatim", async ({
  page,
}) => {
  const calls = [];
  const sourceId = "Sora-SOURCE-001";
  const evidence = "Historical record: Sora, quoted verbatim.";
  await page.route("http://127.0.0.1:8000/**", async (route) => {
    const req = route.request(),
      path = new URL(req.url()).pathname,
      body = req.postDataJSON();
    calls.push({ path, body });
    const data =
      path === "/dogs"
        ? liveDogs
        : path === "/assess"
          ? {
              ...backendAssessment(body.use_memory),
              summary: `Sora assessment references ${sourceId}.`,
              risks: ["Sora needs human review."],
              next_steps: ["Review Sora with the shelter team."],
              recalled_cases: body.use_memory
                ? [
                    {
                      dog: "Sora",
                      source_id: sourceId,
                      lesson: evidence,
                      why_relevant: "Sora historical relevance.",
                    },
                  ]
                : [],
            }
          : path === "/why"
            ? {
                ...checkpointReply,
                answer: "Sora design answer.",
                source_id: sourceId,
                evidence,
              }
            : { status: "ok", memory_count: 1 };
    await route.fulfill({ json: data });
  });
  await page.goto("/");
  await page.getByLabel("Data source").selectOption("preview");
  await expect(page.locator(".identity h2")).toContainText("Sophie");
  await expect(
    page.getByRole("button", { name: "Case 04: Sophie" }),
  ).toBeVisible();
  await expect(page.locator(".case-disclosure")).toContainText(
    "Name-use permission has not been confirmed",
  );
  await page.getByLabel("Data source").selectOption("live");
  await expect(page.locator(".identity h2")).toContainText("Sophie");
  await page
    .getByRole("button", {
      name: "Compare with and without memory",
      exact: true,
    })
    .click();
  await expect(page.locator(".assessment-summary").last()).toHaveText(
    `Sophie assessment references ${sourceId}.`,
  );
  await expect(page.locator(".assessment-summary").first()).toHaveText(
    `Sophie assessment references ${sourceId}.`,
  );
  expect(
    calls.filter((c) => c.path === "/assess").map((c) => c.body.dog_id),
  ).toEqual(["sora", "sora"]);
  await expect(page.locator(".future").last()).toContainText(
    "Sophie needs human review.",
  );
  await expect(page.locator(".future").last()).toContainText(
    "Review Sophie with the shelter team.",
  );
  if (
    !(await page
      .locator(".evidence-entry")
      .first()
      .evaluate((el) => el.open))
  )
    await page.locator(".evidence-entry summary").click();
  await expect(page.locator(".evidence-entry summary")).toContainText("Sophie");
  await expect(page.locator(".evidence-body")).toContainText(sourceId);
  await expect(page.locator(".evidence-body")).toContainText(evidence);
  await expect(page.locator(".evidence-body")).toContainText(
    "Sora historical relevance.",
  );
  await page.getByRole("button", { name: "Present", exact: true }).click();
  await expect(page.locator(".identity h2")).toContainText("Sophie");
  await page.keyboard.press("Escape");
  await page
    .getByRole("button", { name: "Why were you built this way?" })
    .click();
  await expect(page.locator(".checkpoint-answer")).toHaveText(
    "Sophie design answer.",
  );
  await page.locator(".checkpoint-evidence summary").click();
  await expect(page.locator(".checkpoint-evidence pre")).toHaveText(evidence);
  await expect(page.getByRole("dialog")).toContainText(sourceId);
});

test("illustrated WebP portraits replace every identity image and respect reduced motion", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.getByLabel("Data source").selectOption("preview");
  const files = ["tofu", "dunkin", "leo", "sophie"];
  for (let index = 0; index < files.length; index++) {
    const image = page.locator(".dog-card img").nth(index);
    await expect(image).toHaveAttribute("src", `/dogs/${files[index]}.webp`);
    await expect
      .poll(() => image.evaluate((el) => el.complete && el.naturalWidth > 0))
      .toBe(true);
  }
  await expect(page.locator(".dog-card-info>span")).toHaveCount(0);
  await expect(page.locator(".portrait img")).toHaveAttribute(
    "src",
    "/dogs/sophie.webp",
  );
  await expect(page.locator(".case-disclosure")).toContainText(
    "All case histories and illustrations are fictional and do not describe the actual pets.",
  );
  await page.getByRole("button", { name: "Case 03: Leo" }).click();
  await expect(page.locator(".portrait img")).toHaveAttribute(
    "src",
    "/dogs/leo.webp",
  );
  await page.getByRole("button", { name: "Present", exact: true }).click();
  await expect(page.locator(".portrait img")).toHaveAttribute(
    "src",
    "/dogs/leo.webp",
  );
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Case 04: Sophie" }).click();
  await page
    .getByRole("button", {
      name: "Compare with and without memory",
      exact: true,
    })
    .click();
  await expect(page.locator(".knowledge-link img").first()).toHaveAttribute(
    "src",
    "/dogs/leo.webp",
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.locator(".portrait").hover();
  expect(
    await page
      .locator(".portrait img")
      .evaluate((el) => getComputedStyle(el).transform),
  ).toBe("none");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByLabel("Data source").selectOption("preview");
  await expect(page.locator(".portrait img")).toHaveAttribute(
    "src",
    "/dogs/sophie.webp",
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
