import { test, expect } from "@playwright/test";
const dogs = [
  {
    id: "sora",
    name: "Sora",
    observations: "Soft food is easier to eat.",
    story: "An adult home is proposed.",
  },
  {
    id: "leo",
    name: "Leo",
    observations: "Meal discomfort was observed.",
    story: "Previous case.",
  },
];
const answer = (memory) => ({
  summary: memory ? "Assessment with returned memory." : "Baseline assessment.",
  risks: ["Review the observation."],
  possible_causes: ["Cause is unconfirmed."],
  next_steps: ["Check the existing record.", "Ask a shelter professional."],
  recalled_cases: memory
    ? [
        {
          dog: "Leo",
          lesson: "The previous observation needed human review.",
          why_relevant: "Both case records concern meals.",
          source_id: "UX-TEST-SOURCE",
        },
      ]
    : [],
});
async function setup(page, calls) {
  await page.route("http://127.0.0.1:8000/**", async (route) => {
    const path = new URL(route.request().url()).pathname,
      body = route.request().postDataJSON();
    calls.push({ path, body });
    await route.fulfill({
      json:
        path === "/dogs"
          ? dogs
          : path === "/assess"
            ? answer(body.use_memory)
            : { status: "ok", memory_count: 7 },
    });
  });
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Assess animal", exact: true }),
  ).toBeEnabled();
}
test("live default, full-width single assessment, sequential comparison and understandable source evidence", async ({
  page,
}) => {
  const calls = [];
  await setup(page, calls);
  await expect(page.getByLabel("Data source")).toHaveValue("live");
  await expect(
    page.getByText("An AI memory system for animal shelters."),
  ).toBeVisible();
  await page
    .getByRole("textbox", {
      name: "Where is this animal staying?",
      exact: true,
    })
    .fill("Room X");
  await page
    .getByRole("button", { name: "Assess animal", exact: true })
    .click();
  await expect(page.locator(".future")).toHaveCount(1);
  await expect(page.locator(".comparison")).toHaveClass(/single-assessment/);
  await expect(
    page.getByRole("heading", { name: "Assessment with returned memory." }),
  ).toBeVisible();
  expect(calls.filter((c) => c.path === "/assess").map((c) => c.body)).toEqual([
    { dog_id: "sora", use_memory: true, location: "Room X" },
  ]);
  await expect(
    page.getByText("What we learned from previous animals."),
  ).toBeVisible();
  await expect(page.locator(".evidence-body")).toBeVisible();
  await expect(page.locator(".evidence-entry")).toContainText(
    "Both case records concern meals.",
  );
  await expect(page.locator(".evidence-entry")).toContainText("UX-TEST-SOURCE");
  await expect(page.locator(".knowledge-link img")).toHaveAttribute(
    "src",
    "/dogs/leo.webp",
  );
  await expect(page.locator('[data-case="leo"]')).toHaveClass(
    /recalled-source/,
  );
  await page
    .getByRole("button", {
      name: "Compare with and without memory",
      exact: true,
    })
    .click();
  await expect(page.locator(".future")).toHaveCount(2);
  await expect(
    page.getByRole("heading", { name: "Baseline assessment." }),
  ).toBeVisible();
  expect(
    calls
      .filter((c) => c.path === "/assess")
      .slice(-2)
      .map((c) => c.body),
  ).toEqual([
    { dog_id: "sora", use_memory: false, location: "Room X" },
    { dog_id: "sora", use_memory: true, location: "Room X" },
  ]);
  await expect(page.getByRole("switch")).toHaveCount(0);
  await expect(page.getByText("Single run", { exact: true })).toHaveCount(0);
});
test("visible narration sends only full case facts and returned recommendations; finding input is discoverable", async ({
  page,
}) => {
  const calls = [];
  await setup(page, calls);
  await page.route("http://127.0.0.1:8000/narrate", async (route) => {
    calls.push({ path: "/narrate", body: route.request().postDataJSON() });
    await route.fulfill({
      status: 503,
      json: {
        detail: "Controlled voice test failure; text remains available.",
      },
    });
  });
  const story = page.getByRole("button", {
    name: "Narrate Sophie story",
    exact: true,
  });
  await expect(story).toHaveText(/Listen to my story/);
  await story.click();
  await expect(page.getByRole("alert")).toBeVisible();
  expect(calls.find((c) => c.path === "/narrate").body.text).toBe(
    "Meet Sophie. Soft food is easier to eat. An adult home is proposed.",
  );
  await page
    .getByRole("button", { name: "Assess animal", exact: true })
    .click();
  const rec = page.getByRole("button", {
    name: "Narrate Sophie recommendations with memory",
  });
  await expect(rec).toHaveText(/Listen to recommendations/);
  await rec.click();
  await expect
    .poll(() => calls.filter((c) => c.path === "/narrate").length)
    .toBe(2);
  expect(calls.filter((c) => c.path === "/narrate").at(-1).body.text).toBe(
    answer(true).next_steps.join("\n"),
  );
  await page
    .getByRole("button", { name: "Record a new finding", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText("Speak a finding");
  await expect(page.getByRole("dialog")).toContainText(
    "Or type an observation",
  );
  await expect(page.getByRole("dialog")).toContainText(
    "Review and edit every finding before saving to Cognee.",
  );
  await expect(
    page.getByRole("textbox", {
      name: "What should the agent know?",
      exact: true,
    }),
  ).toBeEnabled();
  expect(calls.some((c) => c.path === "/corrections")).toBe(false);
});
test("failed live loading never silently substitutes practice results", async ({
  page,
}) => {
  await page.route("http://127.0.0.1:8000/**", (r) =>
    r.fulfill({ status: 503, json: { detail: "Offline" } }),
  );
  await page.goto("/");
  await expect(page.getByLabel("Data source")).toHaveValue("live");
  await expect(
    page.getByRole("button", { name: "Assess animal", exact: true }),
  ).toBeDisabled();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(
    page.getByText("Illustrative fixture", { exact: true }),
  ).toHaveCount(0);
  await page.getByLabel("Data source").selectOption("preview");
  await expect(
    page.getByLabel("Data source").locator("option:checked"),
  ).toHaveText("Practice demo");
  await page
    .getByRole("button", { name: "Assess animal", exact: true })
    .click();
  await expect(page.locator(".future")).toHaveCount(1);
  await expect(
    page.getByText("Illustrative fixture", { exact: true }),
  ).toBeVisible();
});
