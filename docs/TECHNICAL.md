# Second Chance — technical documentation

An AI agent that helps animal shelters remember why adoptions failed, and apply those
lessons to other dogs. Humans always make the final adoption decision.

It has two parts: a FastAPI backend with Cognee memory (this folder's `.py` files) and a
React frontend (`src/`).

## Run it locally

For the current non-destructive setup and UI labels, start with the [project README](../README.md#run-locally). The initialization commands below apply only to fresh, disposable storage. Never run reset or demo scripts against the current recording environment.


1. `uv venv --python 3.12 && uv pip install -r requirements.txt`
2. Create `.env` (never commit it). Use absolute paths:
   ```
   LLM_PROVIDER=openai
   LLM_API_KEY=your-key
   DATA_ROOT_DIRECTORY=/absolute/path/to/second-chance/.cognee/data
   SYSTEM_ROOT_DIRECTORY=/absolute/path/to/second-chance/.cognee/system
   ```
3. `./reset.sh --build` loads the demo dogs and saves a clean copy (about 1 minute).
   It needs the [Entire CLI](https://entire.io) and this repo's checkpoints for `/why`.
4. `.venv/bin/uvicorn main:app --port 8000`
5. In a second terminal: `npm install`, then `npm run dev`
6. Open http://localhost:3000; **Live assessment** is selected by default.
   The dog the backend calls Sora is shown as Sophie.

Only `http://localhost:3000` and `http://127.0.0.1:3000` may call the API from a browser.

## API

| Endpoint | Request | Response |
|---|---|---|
| `GET /health` | | `status`, `memory_count` (number of stored sources) |
| `GET /dogs` | | list of `id`, `name`, `story`, `observations` |
| `POST /assess` | `dog_id`, `use_memory`, optional `location` | `summary`, `risks[]`, `possible_causes[]`, `next_steps[]`, `recalled_cases[]` (`dog`, `lesson`, `why_relevant`, `source_id`) |
| `POST /corrections` | `dog_id`, `correction` | `saved`, `lesson`, `source_id` |
| `GET /why` | optional `?question=` | `question`, `answer`, `source_id`, `checkpoint_id`, `commit`, `evidence` |

`location` is where the dog is housed now, such as `"Kennel 4"`. A hazard tied to a place is
recalled only when the dog is in that place. Elsewhere, or with no `location`, only the
general lesson from that incident is used. Names must match apart from case, spaces and
punctuation, so use the same name for a place everywhere.

One dog can appear in `recalled_cases` more than once, with a different `source_id` each time.
Errors return `{"detail": ...}`: 404 for an unknown dog, 422 for a bad request, 503 from
`/why` when the checkpoint is not loaded.

## Rehearse and test

The following maintenance and live evaluation scripts are not part of routine startup. Stop the API first: the graph database allows one process at a time. `reset.sh` and `demo.sh` replace demo memory; do not run them against the recording environment.

- `./reset.sh` restores the clean demo memory, without Leo's correction.
- `./demo.sh` runs the full demo, including a restart, then resets.
- `./hard_test.sh` checks, in separate storage, that Leo's correction reaches Sora but does not mislead Dunkin.
- `./kennel_test.sh` checks, in separate storage, that a shelter-specific incident (a damaged
  bar in Kennel 4) is recalled after a restart for the next dog housed there.
- `.venv/bin/python -m pytest -q test_api.py` runs fast contract tests with no API calls.
- `npx playwright test` runs the browser tests, with the frontend already running on port 3000.

## Evaluation results

Live runs against OpenAI and Cognee on December 15, 2026, including the failures. The dogs
are fictional. Each run uses fresh storage and restarts the API between saving and recalling.
These are small samples with keyword checks, so they show the behaviour works in the demo
scenarios, not how often it would be right in a real shelter.

### Leo's correction reaches Sora without misleading Dunkin (`hard_test.sh`)

| Version | Runs | Result |
|---|---|---|
| Team's records, first version | 1 | Both checks passed, but reading the output showed an **error**: the cracked tooth was credited to `FN-002`, which never mentions it |
| After limiting each lesson to its own source, with a check for it | 3 | 3 of 3 passed all 3 checks |
| After the hazard rule below | 1 | Passed all 3 checks |
| After the location safeguard below | 2 | 2 of 2 passed all 3 checks |
| Merged submission branch | 1 | Passed all 3 checks |

In every run `COR-001` ranked 4th of 8 sources for Sora. An ordinary model also suggests a
dental check for Sora without memory, because her note says no dental exam is on file. Memory
adds the confirmed case, its source and its limits.

### Shelter-specific memory: the damaged bar in Kennel 4 (`kennel_test.sh`)

| Version | Runs | Result |
|---|---|---|
| First version | 1 | **Failed** 1 of 4 checks: it said to inspect Kennel 4 but not to ask about the repair |
| After a general rule to ask whether a known hazard was fixed | 3 | 3 of 3 passed all 4 checks |
| Same two versions, Sora in Kennel 2 (not scored then) | 4 | **Wrong in 2 of 4**: it also suggested checking Kennel 2 for damaged bars |
| After the location safeguard, with 4 more checks | 3 | 3 of 3 passed all 8 checks |
| Merged submission branch | 3 | **1 of 3 stopped early**: `POST /corrections` returned a server error before any check ran. Cause not found. The other 2 passed all 8 checks |

Next steps about the kennel, from the first run of the final version:

| Sora's location | Memory | Advice about the kennel |
|---|---|---|
| Kennel 4 | Off | None |
| Kennel 4 | On | "Inspect the damaged bar in Kennel 4 and find out whether it has been repaired; do not assume it affected Sora." |
| Kennel 2 | On | None |
| Not given | On | None |

All four conditions kept the advice to keep the visiting child away during meals.

### Known limits

- The model decides, when a correction is saved, whether it is tied to a place. If it misses
  that, the safeguard cannot apply.
- A correction can fail with a server error, as above. The form keeps the text so it can be
  submitted again.
- Recall has only been tested with up to 9 sources.
- Saving a correction took 11 to 34 seconds in full demo runs. The first recall after a start
  took about 15 to 22 seconds.

## Frontend

A React/Vite casebook for comparing shelter animal assessments with and without persistent memory. The four cases are fictional; portraits are locally served illustrations cropped from the supplied `second-chance-dogs.png` artwork. All case histories and illustrations are fictional and do not describe the actual pets.

`npm run dev` serves strict port 3000. `npm run build` creates the production bundle.

### Backend integration

Default API origin: `http://127.0.0.1:8000`. Set `VITE_API_URL` to override. Frontend code lives exclusively in `src/`.

The interface starts in **Live assessment** mode and loads actual backend profiles. **Practice demo** is an explicitly selected fixture mode: its static demonstrations are not model output or persistent-memory retrieval. Practice corrections are not persisted and do not alter fixture evidence. Failed live requests never silently substitute fixtures. Older test names and historical notes may still call these modes preview and live API.

- `GET /health`: reads `status` and the actual `memory_count`; probes on load, every 30 seconds, and on status click. Unavailable counts are not fabricated.
- `GET /dogs`: array of `{ id, name, story, observations }`. Live mode displays backend stories and observations, with illustrative local portraits. Failed loading disables live assessments.
- `POST /assess`: `{ dog_id, use_memory, location }`. Comparison calls this sequentially, first `false`, then `true`, for compatibility with the local graph database. There is no `/compare` request. A completed baseline remains visible if the memory-enabled call fails.
- Assessments display the returned `summary`, `risks`, `possible_causes`, `next_steps`, and `recalled_cases`. Recalled cases display `dog`, `lesson`, `why_relevant`, and `source_id` verbatim. Multiple sources from one dog remain separate entries and inspect actions; one geometric animal connection is labeled with all its returned source IDs. The API supplies no recall status, duration, or human-review status; these are not invented. Human judgment remains an interface policy.
- `POST /corrections`: `{ dog_id, correction }`. The form collects a human correction, uses a 120-second timeout, and displays actual elapsed seconds. Saved confirmation requires `saved: true`; the returned `lesson` and `source_id` are shown in the correction receipt. Unconfirmed saves preserve the form. Assessment requests also allow 120 seconds because recall and model generation can be slow.
- `GET /why`: in live mode the design-record button requests the backend's default question and displays the returned `question`, `answer`, `source_id`, `checkpoint_id`, `commit`, and expandable `evidence` text. It allows 120 seconds for recall and model generation. Loading, malformed-response and server-error states never substitute checkpoint data. A 503 explains that the checkpoint must be loaded into backend memory; retry repeats the real request. Preview mode makes no `/why` request and prompts switching to live mode.
- Backend CORS permits only `http://localhost:3000` and `http://127.0.0.1:3000`. Start the backend and load its data as described above. Backend resets and source loading are not run by this frontend.

**Assess animal** requests one memory-enabled assessment and displays one full-width result. **Compare with and without memory** requests the two conditions sequentially and displays both. There is no memory toggle in the final UI. All placement decisions remain with humans. The frontend does not claim to restart or persist an agent; the restart demonstration requires the backend to be restarted independently.

Portrait assets: optimized WebP quadrants from the supplied artwork: top left → `leo.webp`, top right → `dunkin.webp`, bottom left → `tofu.webp`, bottom right → `sophie.webp`. The internal `sora` ID resolves to `sophie.webp`. Each crop excludes the thin central separator and preserves the supplied illustration. The casebook, memory trail and presentation mode share the local asset lookup; identity labels show names only. Hover scaling respects reduced motion. Typography: locally served Instrument Sans and IBM Plex Mono, with system fallbacks. Their SIL Open Font License files are included in `public/fonts/`.

### Validation

```sh
npm run build
npx playwright test
```

Browser tests use the existing frontend server on port 3000. Screenshots include `artifacts/desktop-1440.png` (1440×900), `artifacts/desktop-1920.png` (1920×1080), `artifacts/mobile.png` (390×844 full page), the preview comparison and correction form. `recall-contract-test.png` and `presentation-contract-test.png` are visibly labeled simulations using intercepted API responses, not actual Cognee retrieval.

Entire configurations and Git hooks are preserved. Commits create checkpoints via the existing Entire integration.

### Design and interaction decisions

The casebook uses paper white (`#F4F1E9`), ink (`#202020`), cobalt (`#203DB5`) and vermilion (`#E64A35`). Cobalt identifies the active case and requested memory condition; vermilion marks preview context. A typographic wordmark, local sans-serif type, sharp rules and a contact-sheet animal index replace the marketing hero and repeating cards. Portraits are illustrative, never evidence. Ages, breeds and invented histories have been removed. Preview case facts mirror `dogs.py` at `ff6a8fa`; Sora's initial record contains no Leo correction.

- **Memory in motion:** only live `recalled_cases` can highlight source animals and draw SVG connections to the selected case. Endpoints are measured from rendered case files. Each returned lesson is shown in condition B; its relevance and provenance can be inspected below. Preview fixtures never trigger a live recall connection. On narrow screens the source-to-animal link remains inside each evidence entry. Reduced motion disables the drawing and reveal animations.
- **Comparison:** the two `/assess` requests remain sequential. Exact string matches within the same response field receive an “In both” annotation; the different-wording filter hides only those exact matches. No semantic similarity, better outcome, diagnosis or causal influence is inferred. A failed second request retains the completed baseline.
- **Corrections:** the form shows the selected animal's current observation and the entered human correction. Only `saved: true` produces the saved trail entry containing the submitted correction and returned lesson. This entry explicitly separates confirmed storage from unverified future recall. The 120-second timeout, genuine elapsed timer, disabled controls and preserved unsuccessful submissions remain intact.
- **Provenance:** absent original memory observations and source IDs are explicitly labeled. A current `/dogs` observation is identified as a current case record, not a timestamped source. The `/why` dialog displays only actual backend-returned checkpoint data in live mode; preview mode has no fabricated checkpoint. Missing source identifiers from older responses remain explicitly labeled.
- **Presentation:** the Present control (or `P`) enlarges case details, assessments and evidence while hiding secondary controls. Use `1`–`4` to select animals; arrow keys navigate in presentation mode; `Escape` exits. Shortcuts do not intercept form entry. Dialogs trap focus, restore the triggering control, and remain open during an in-flight save.

Browser coverage includes preview and live-contract flows, sequential requests, text comparison filters, source highlighting, evidence expansion, correction confirmation after simulated 61- and 119-second waits, presentation shortcuts, reduced motion, and all three target viewport sizes. API contract tests simulate responses and do not establish that a local persistent-memory engine is running.

The source-provenance integration is validated against `987321d`: tests cover two distinct sources recalled from Leo without collapsing their lessons, source IDs in connections and correction receipts, and `/why` loading, success, 503, retry, malformed data, verbatim multiline evidence, and mobile overflow. These are controlled API contract tests; they do not establish that the backend or its Entire checkpoint dataset is running locally.

### Location-aware assessment

The selected animal's **Where is this animal staying?** field accepts free text (up to the backend's 100-character limit), with `e.g. Kennel 4` as a placeholder rather than a prefilled fact. Each animal keeps its own location draft for this page session. Presentation mode retains the editable field. Leading/trailing whitespace is trimmed when sending; a blank location is sent as `null`.

Both sequential comparison requests share the same snapshotted location, and single assessments include it too. Editing location clears the previous results and evidence; editing is disabled while requests are running. Preview fixtures remain static and do not perform location-aware retrieval.

The backend has no typed environmental-hazard flag. Live recalled sources that explicitly mention the entered location in their lesson or relevance receive a prominent location-context treatment, showing the exact returned lesson, relevance and source ID. This is a case-insensitive, whitespace-normalized text match with letter/number boundaries, not a hazard classifier or a claim about current conditions. No environmental incident, repair status or memory response is supplied by the frontend. Other returned sources remain available without being labeled location-specific.

Tests verify identical locations in both comparison bodies, arbitrary free-text locations, single memory-enabled requests, blank values, presentation visibility, per-animal drafts, result invalidation, and source-linked location emphasis only after matching API evidence is returned. Existing correction, provenance and `/why` coverage remains in place.

### Display name

Sophie is the frontend display name for backend dog ID `sora`. Presentation labels and assessment prose apply that alias without mutating API data or request identifiers. Source identifiers, quoted historical lessons and relevance, correction evidence and raw checkpoint evidence remain verbatim, including any historical use of Sora. The interface labels histories as fictional and portraits as illustrative; name-use permission is marked unconfirmed until permission is actually obtained.

## Voice to Memory and narration

Voice work was developed on `feature/voice-ai`, based on integrated commit `cc41216`. The final tested application commit is `d76d50e`; the submission merges its history into `main` without changing application code.

In **Live assessment**, choose **Record a new finding**, then **Record correction** inside the human correction modal. Browser MediaRecorder captures up to 60 seconds. Stop sends the recording to the local backend, which uses Deepgram **Nova-3**. Microphone tracks are stopped before transcription processing. Closing or canceling the modal also stops recording and aborts pending client requests. Late permission grants are released. Transcriptions append to existing manual text, remain editable, and are **never saved automatically**. Only the existing explicitly submitted `/corrections` request can save approved text to Cognee. Manual typing remains available when permissions, browser support, or a voice service fails.

**Listen to my story** narrates the animal name, current observations and placement history together. **Listen to recommendations** reads the actual returned next steps. The speaker controls narrate the visible case story (preview stories are labeled preview) and, in live mode, the actual `next_steps` returned by an assessment. They do not invent or rewrite recommendations. Playback supports pause, resume, stop, and replay. Only one narration plays at once. Switching cases or changing assessment text stops and releases old audio. The waveform is an animated activity indicator, not a measured sound-level display; reduced-motion preferences disable animation.

### Backend-only configuration

Configure these only in `~/Workspace/second-chance-backend/.env`, which is ignored by Git. Never use `VITE_` prefixes, paste credentials into chat, or place them in frontend files:

- `DEEPGRAM_API_KEY`
- `ELEVENLABS_API_KEY`
- `ELEVENLABS_VOICE_ID`
- `ELEVENLABS_MODEL_ID`

The backend uses the configured ElevenLabs voice and model without substituting defaults. `voice.py` has no dependency on Cognee or the memory writer. No SDK dependencies were added; the backend uses existing `httpx`, FastAPI and python-dotenv.

- `POST /transcribe`: raw browser audio with its real MIME type; returns `{ "transcript": "..." }`. Maximum 10 MiB. Empty audio, unsupported MIME types and unrecognized speech have explicit errors.
- `POST /narrate`: `{ "text": "the visible story or returned recommendations" }`; returns MP3 audio. Text is limited to 5,000 characters. Audio URLs exist only in browser memory and are revoked on cleanup.
- Both provider calls and browser requests allow 120 seconds. Provider auth headers and raw error bodies are never returned to the browser.

### Maintenance restart commands — not for the recording

Use only during planned maintenance, after recording. These commands stop listeners; they are not required when the application is already running. For ordinary startup, use the safe commands in the project README:

```sh
cd ~/Workspace/second-chance-backend
for voice_pid in $(lsof -tiTCP:8000 -sTCP:LISTEN); do kill -TERM "$voice_pid"; done
sleep 1
.venv/bin/uvicorn main:app --host 127.0.0.1 --port 8000
```

```sh
cd ~/Workspace/second-chance
for voice_pid in $(lsof -tiTCP:3000 -sTCP:LISTEN); do kill -TERM "$voice_pid"; done
sleep 1
npm run dev
```

Use `http://localhost:3000` so the browser has a secure localhost context for microphone access. The API remains `http://127.0.0.1:8000`. Do not run `reset.sh` or reload shelter memory to start voice services.

### Verification

```sh
cd ~/Workspace/second-chance
npx playwright test
npm run build
```

```sh
cd ~/Workspace/second-chance-backend
.venv/bin/python -m pytest -q test_api.py test_voice.py
```

Automated recording tests use explicitly controlled browser/provider doubles to verify resource cleanup, permission errors, editing, no auto-save, cancellation and playback controls. Real provider verification separately returned ElevenLabs MP3 audio using the configured voice/model, then transcribed that audio through real Deepgram Nova-3. The shelter memory count stayed at seven before and after. Real browser MP3 decoding, pause, resume and stop were verified for stories and fresh backend-returned assessment recommendations. Narration matches the returned recommendation text with only the existing Sora-to-Sophie display alias applied. This provider round-trip is not a physical-microphone speech test; that check requires the user to speak into the microphone and confirm the editable transcription. No verification recording was submitted as a correction.

Official provider references: [Deepgram prerecorded audio](https://developers.deepgram.com/docs/pre-recorded-audio), [ElevenLabs create speech](https://elevenlabs.io/docs/api-reference/text-to-speech/convert).
