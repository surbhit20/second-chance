import { test, expect } from "@playwright/test";

const dogs = [
  {
    id: "sora",
    name: "Sora",
    story: "Sora is waiting for adoption.",
    observations: "Growls while eating.",
  },
  {
    id: "leo",
    name: "Leo",
    story: "Waiting for adoption.",
    observations: "Drops dry food.",
  },
];
const result = {
  summary: "Returned assessment.",
  risks: [],
  possible_causes: [],
  next_steps: ["Arrange a human review.", "Check the current record."],
  recalled_cases: [],
};
async function setup(page, handle) {
  await page.route("http://127.0.0.1:8000/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (await handle?.(route, path)) return;
    await route.fulfill({
      json:
        path === "/dogs"
          ? dogs
          : path === "/assess"
            ? result
            : { status: "ok", memory_count: 7 },
    });
  });
  await page.goto("/");
  await page.getByLabel("Data source").selectOption("live");
}
async function correction(page) {
  await page.getByRole("button", { name: "Record a new finding" }).click();
}
async function mockRecorder(page, { denied = false, late = false } = {}) {
  await page.addInitScript(
    ({ denied, late }) => {
      window.__mic = { stops: 0, requests: 0 };
      const stream = {
        getTracks: () => [{ stop: () => window.__mic.stops++ }],
      };
      Object.defineProperty(navigator, "mediaDevices", {
        configurable: true,
        value: {
          getUserMedia: async () => {
            window.__mic.requests++;
            if (denied) throw new DOMException("Denied", "NotAllowedError");
            if (late)
              return new Promise((resolve) => {
                window.__grantMic = () => resolve(stream);
              });
            return stream;
          },
        },
      });
      window.MediaRecorder = class {
        static isTypeSupported(type) {
          return type.startsWith("audio/webm");
        }
        constructor() {
          this.state = "inactive";
          this.mimeType = "audio/webm;codecs=opus";
        }
        start() {
          this.state = "recording";
        }
        stop() {
          this.state = "inactive";
          queueMicrotask(() => {
            this.ondataavailable?.({
              data: new Blob(["controlled-test-audio"], {
                type: this.mimeType,
              }),
            });
            this.onstop?.();
          });
        }
      };
    },
    { denied, late },
  );
}
test.beforeEach(async ({ page }) => {
  page.on("pageerror", (error) => {
    throw error;
  });
});

test("MediaRecorder stops its microphone, appends editable transcription and never auto-saves", async ({
  page,
}) => {
  await mockRecorder(page);
  let pending;
  const saved = [];
  await setup(page, async (route, path) => {
    if (path === "/transcribe") {
      pending = route;
      expect(route.request().headers()["content-type"]).toContain("audio/webm");
      expect(route.request().postData()).toBe("controlled-test-audio");
      return true;
    }
    if (path === "/corrections") {
      saved.push(route.request().postDataJSON());
      await route.fulfill({
        json: {
          saved: true,
          lesson: "Approved lesson.",
          source_id: "TEST-VOICE-COR",
        },
      });
      return true;
    }
  });
  await correction(page);
  const text = page.getByRole("textbox", {
    name: "What should the agent know?",
    exact: true,
  });
  await text.fill("Existing manual note.");
  await page.getByRole("button", { name: "Record correction" }).click();
  await expect(
    page.getByRole("button", { name: /Stop recording/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Submit human correction" }),
  ).toBeDisabled();
  await page.getByRole("button", { name: /Stop recording/ }).click();
  await expect.poll(() => Boolean(pending)).toBe(true);
  expect(await page.evaluate(() => window.__mic.stops)).toBe(1);
  await expect(
    page.getByRole("button", { name: "Transcribing…" }),
  ).toBeDisabled();
  await text.fill("Edited while processing.");
  expect(saved).toEqual([]);
  await pending.fulfill({
    json: { transcript: "A dictated correction for review." },
  });
  await expect(text).toHaveValue(
    "Edited while processing.\n\nA dictated correction for review.",
  );
  await expect(page.getByText(/Transcribed\. Review and edit/)).toBeVisible();
  expect(saved).toEqual([]);
  await text.fill("The staff-approved correction.");
  await page.getByRole("button", { name: "Submit human correction" }).click();
  await expect(page.locator(".saved-entry")).toContainText("TEST-VOICE-COR");
  expect(saved).toEqual([
    { dog_id: "sora", correction: "The staff-approved correction." },
  ]);
});

test("cancel, close and late microphone permission release resources without transcription", async ({
  page,
}) => {
  await mockRecorder(page);
  let uploads = 0;
  await setup(page, async (route, path) => {
    if (path === "/transcribe") uploads++;
    return false;
  });
  await correction(page);
  await page.getByRole("button", { name: "Record correction" }).click();
  await page.getByRole("button", { name: /Stop recording/ }).waitFor();
  await page.getByRole("button", { name: "Cancel voice input" }).click();
  expect(await page.evaluate(() => window.__mic.stops)).toBe(1);
  expect(uploads).toBe(0);
  await page.getByRole("button", { name: "Record correction" }).click();
  await page.getByRole("button", { name: /Stop recording/ }).waitFor();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(await page.evaluate(() => window.__mic.stops)).toBe(2);
  expect(uploads).toBe(0);
  await page.addInitScript(() => {});
});

test("late permission after closing the modal is stopped immediately", async ({
  page,
}) => {
  await mockRecorder(page, { late: true });
  await setup(page);
  await correction(page);
  await page.getByRole("button", { name: "Record correction" }).click();
  await expect
    .poll(() => page.evaluate(() => Boolean(window.__grantMic)))
    .toBe(true);
  await page.keyboard.press("Escape");
  await page.evaluate(() => window.__grantMic());
  await expect.poll(() => page.evaluate(() => window.__mic.stops)).toBe(1);
});

test("permission denial and provider failure preserve manual text", async ({
  page,
}) => {
  await mockRecorder(page, { denied: true });
  await setup(page);
  await correction(page);
  const text = page.getByRole("textbox", {
    name: "What should the agent know?",
    exact: true,
  });
  await text.fill("Manual fallback.");
  await page.getByRole("button", { name: "Record correction" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "permission was denied",
  );
  await expect(text).toHaveValue("Manual fallback.");
  await expect(
    page.getByRole("button", { name: "Submit human correction" }),
  ).toBeEnabled();
});

test("server transcription errors never replace text or trigger memory writes", async ({
  page,
}) => {
  await mockRecorder(page);
  let writes = 0;
  await setup(page, async (route, path) => {
    if (path === "/transcribe") {
      await route.fulfill({
        status: 503,
        json: {
          detail: "Voice backend unavailable. Manual text remains available.",
        },
      });
      return true;
    }
    if (path === "/corrections") writes++;
    return false;
  });
  await correction(page);
  const text = page.getByRole("textbox", {
    name: "What should the agent know?",
    exact: true,
  });
  await text.fill("Keep this manual note.");
  await page.getByRole("button", { name: "Record correction" }).click();
  await page.getByRole("button", { name: /Stop recording/ }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "Voice backend unavailable",
  );
  await expect(text).toHaveValue("Keep this manual note.");
  expect(writes).toBe(0);
  expect(await page.evaluate(() => window.__mic.stops)).toBe(1);
});

async function mockAudio(page) {
  await page.addInitScript(() => {
    window.__audios = [];
    window.Audio = class {
      constructor(src) {
        this.src = src;
        this.currentTime = 0;
        this.pauses = 0;
        this.plays = 0;
        window.__audios.push(this);
      }
      async play() {
        this.plays++;
      }
      pause() {
        this.pauses++;
      }
    };
  });
}

test("narration speaks actual story/recommendations and supports pause, resume, stop and one active player", async ({
  page,
}) => {
  await mockAudio(page);
  const speech = [];
  await setup(page, async (route, path) => {
    if (path === "/narrate") {
      speech.push(route.request().postDataJSON());
      await route.fulfill({
        body: Buffer.from("test-mp3"),
        contentType: "audio/mpeg",
      });
      return true;
    }
    return false;
  });
  await page
    .getByRole("button", { name: "Narrate Sophie story", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Pause Sophie story", exact: true }),
  ).toBeVisible();
  expect(speech[0]).toEqual({
    text: "Meet Sophie. Growls while eating. Sophie is waiting for adoption.",
  });
  await page
    .getByRole("button", { name: "Pause Sophie story", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Play Sophie story", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Pause Sophie story", exact: true }),
  ).toBeVisible();
  expect(speech).toHaveLength(1);
  await page
    .getByRole("button", {
      name: "Compare with and without memory",
      exact: true,
    })
    .click();
  await expect(
    page.getByRole("button", {
      name: "Narrate Sophie recommendations with memory",
    }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Narrate Sophie recommendations with memory" })
    .click();
  await expect(
    page.getByRole("button", {
      name: "Pause Sophie recommendations with memory",
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Play Sophie story", exact: true }),
  ).toBeVisible();
  expect(speech[1]).toEqual({ text: result.next_steps.join("\n") });
  await page
    .getByRole("button", { name: "Stop Sophie recommendations with memory" })
    .click();
  await expect(
    page.getByRole("button", {
      name: "Play Sophie recommendations with memory",
    }),
  ).toBeVisible();
  expect(await page.evaluate(() => window.__audios.at(-1).currentTime)).toBe(0);
  await page.getByRole("button", { name: "Case 03: Leo" }).click();
  expect(
    await page.evaluate(() => window.__audios.every((a) => a.pauses > 0)),
  ).toBe(true);
});

test("narration failures leave source text available and pending synthesis can be stopped", async ({
  page,
}) => {
  await mockAudio(page);
  let pending;
  await setup(page, async (route, path) => {
    if (path === "/narrate") {
      pending = route;
      return true;
    }
    return false;
  });
  await page
    .getByRole("button", { name: "Narrate Sophie story", exact: true })
    .click();
  await expect.poll(() => Boolean(pending)).toBe(true);
  await page
    .getByRole("button", { name: "Stop Sophie story", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Narrate Sophie story", exact: true }),
  ).toBeEnabled();
  expect(await page.evaluate(() => window.__audios.length)).toBe(0);
  await page.route("http://127.0.0.1:8000/narrate", (route) =>
    route.fulfill({
      status: 502,
      json: { detail: "Speech service unavailable. Text remains available." },
    }),
  );
  await page
    .getByRole("button", { name: "Narrate Sophie story", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText(
    "Speech service unavailable",
  );
  await expect(page.locator(".placement>p")).toHaveText(
    "Sophie is waiting for adoption.",
  );
});

test("unsupported recording keeps the manual correction path usable", async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.MediaRecorder = undefined;
  });
  await setup(page);
  await correction(page);
  await expect(
    page.getByRole("button", { name: "Record correction" }),
  ).toBeDisabled();
  await expect(
    page.getByText(
      "Microphone recording is unavailable in this browser. You can still type.",
    ),
  ).toBeVisible();
  const text = page.getByRole("textbox", {
    name: "What should the agent know?",
    exact: true,
  });
  await text.fill("A manually reviewed correction.");
  await expect(text).toHaveValue("A manually reviewed correction.");
  await expect(
    page.getByRole("button", { name: "Submit human correction" }),
  ).toBeEnabled();
});

test("closing during transcription aborts the request and never injects stale text", async ({
  page,
}) => {
  await mockRecorder(page);
  let pending;
  await setup(page, async (route, path) => {
    if (path === "/transcribe") {
      pending = route;
      return true;
    }
    return false;
  });
  await correction(page);
  await page
    .getByRole("textbox", { name: "What should the agent know?", exact: true })
    .fill("Keep this draft.");
  await page.getByRole("button", { name: "Record correction" }).click();
  await page.getByRole("button", { name: /Stop recording/ }).click();
  await expect.poll(() => Boolean(pending)).toBe(true);
  await page.keyboard.press("Escape");
  await correction(page);
  await expect(
    page.getByRole("textbox", {
      name: "What should the agent know?",
      exact: true,
    }),
  ).toHaveValue("Keep this draft.");
  await expect(
    page.getByRole("button", { name: "Submit human correction" }),
  ).toBeEnabled();
  await pending
    .fulfill({ json: { transcript: "Must not appear after cancellation." } })
    .catch(() => {});
  await expect(
    page.getByRole("textbox", {
      name: "What should the agent know?",
      exact: true,
    }),
  ).toHaveValue("Keep this draft.");
  expect(await page.evaluate(() => window.__mic.stops)).toBe(1);
});
