# Second Chance — shelter memory frontend

A React/Vite casebook for comparing shelter animal assessments with and without persistent memory. The four cases are fictional; portraits are locally served illustrations cropped from the supplied `second-chance-dogs.png` artwork. All case histories and illustrations are fictional and do not describe the actual pets.

## Run

```sh
npm install
npm run dev
```

Preview: http://localhost:3000. The server uses strict port 3000. `npm run build` creates the production bundle.

## Backend integration

Default API origin: `http://127.0.0.1:8000`. Set `VITE_API_URL` to override. Backend must allow the frontend origin through CORS. Frontend code lives exclusively in `src/`; no backend files are created or modified.

The interface starts in **Preview fixtures** mode. These are static, explicitly labeled demonstrations, not model output or actual persistent-memory retrieval. Preview corrections are not persisted and do not alter fixture evidence. Switching to **Live API** never silently substitutes fixtures on request failure.

API compatibility is based on the inspected backend commit `ec96d19` on `origin/feature/memory-engine`. That branch has not been merged or modified. In a separate backend checkout with its dependencies and environment configured, the startup module is `main:app`:

```sh
uvicorn main:app --host 127.0.0.1 --port 8000
```

- `GET /health`: reads `status` and the actual `memory_count`; probes on load, every 30 seconds, and on status click. Unavailable counts are not fabricated.
- `GET /dogs`: array of `{ id, name, story, observations }`. Live mode displays backend stories and observations, with illustrative local portraits. Failed loading disables live assessments.
- `POST /assess`: `{ dog_id, use_memory, location }`. Comparison calls this sequentially, first `false`, then `true`, for compatibility with the local graph database. There is no `/compare` request. A completed baseline remains visible if the memory-enabled call fails.
- Assessments display the returned `summary`, `risks`, `possible_causes`, `next_steps`, and `recalled_cases`. Recalled cases display `dog`, `lesson`, `why_relevant`, and `source_id` verbatim. Multiple sources from one dog remain separate entries and inspect actions; one geometric animal connection is labeled with all its returned source IDs. The API supplies no recall status, duration, or human-review status; these are not invented. Human judgment remains an interface policy.
- `POST /corrections`: `{ dog_id, correction }`. The form collects a human correction, uses a 120-second timeout, and displays actual elapsed seconds. Saved confirmation requires `saved: true`; the returned `lesson` and `source_id` are shown in the correction receipt. Unconfirmed saves preserve the form. Assessment requests also allow 120 seconds because recall and model generation can be slow.
- `GET /why`: in live mode the design-record button requests the backend's default question and displays the returned `question`, `answer`, `source_id`, `checkpoint_id`, `commit`, and expandable `evidence` text. It allows 120 seconds for recall and model generation. Loading, malformed-response and server-error states never substitute checkpoint data. A 503 explains that the checkpoint must be loaded into backend memory; retry repeats the real request. Preview mode makes no `/why` request and prompts switching to live mode.
- Backend CORS permits only `http://localhost:3000` and `http://127.0.0.1:3000`. Start the backend and load its demo/checkpoint datasets in the separate backend checkout using its documented process. Backend resets and source loading are not run by this frontend.

The primary **Run assessment** action compares both memory conditions. The toggle controls the additional single-condition action. All placement decisions remain with humans. The frontend does not claim to restart or persist an agent; the restart demonstration requires the backend to be restarted independently.

Portrait assets: optimized WebP quadrants from the supplied artwork: top left → `leo.webp`, top right → `dunkin.webp`, bottom left → `tofu.webp`, bottom right → `sophie.webp`. The internal `sora` ID resolves to `sophie.webp`. Each crop excludes the thin central separator and preserves the supplied illustration. The casebook, memory trail and presentation mode share the local asset lookup; identity labels show names only. Hover scaling respects reduced motion. Typography: locally served Instrument Sans and IBM Plex Mono, with system fallbacks. Their SIL Open Font License files are included in `public/fonts/`.

## Validation

```sh
npm run build
npx playwright test
```

Browser tests use the existing frontend server on port 3000. Screenshots include `artifacts/desktop-1440.png` (1440×900), `artifacts/desktop-1920.png` (1920×1080), `artifacts/mobile.png` (390×844 full page), the preview comparison and correction form. `recall-contract-test.png` and `presentation-contract-test.png` are visibly labeled simulations using intercepted API responses, not actual Cognee retrieval.

Entire configurations and Git hooks are preserved. Commits create checkpoints via the existing Entire integration. No pushes or merges are performed as part of frontend development.

## Design and interaction decisions

The casebook uses paper white (`#F4F1E9`), ink (`#202020`), cobalt (`#203DB5`) and vermilion (`#E64A35`). Cobalt identifies the active case and requested memory condition; vermilion marks preview context. A typographic wordmark, local sans-serif type, sharp rules and a contact-sheet animal index replace the marketing hero and repeating cards. Portraits are illustrative, never evidence. Ages, breeds and invented histories have been removed. Preview case facts mirror `dogs.py` at `ff6a8fa`; Sora's initial record contains no Leo correction.

- **Memory in motion:** only live `recalled_cases` can highlight source animals and draw SVG connections to the selected case. Endpoints are measured from rendered case files. Each returned lesson is shown in condition B; its relevance and provenance can be inspected below. Preview fixtures never trigger a live recall connection. On narrow screens the source-to-animal link remains inside each evidence entry. Reduced motion disables the drawing and reveal animations.
- **Comparison:** the two `/assess` requests remain sequential. Exact string matches within the same response field receive an “In both” annotation; the different-wording filter hides only those exact matches. No semantic similarity, better outcome, diagnosis or causal influence is inferred. A failed second request retains the completed baseline.
- **Corrections:** the form shows the selected animal's current observation and the entered human correction. Only `saved: true` produces the saved trail entry containing the submitted correction and returned lesson. This entry explicitly separates confirmed storage from unverified future recall. The 120-second timeout, genuine elapsed timer, disabled controls and preserved unsuccessful submissions remain intact.
- **Provenance:** absent original memory observations and source IDs are explicitly labeled. A current `/dogs` observation is identified as a current case record, not a timestamped source. The `/why` dialog displays only actual backend-returned checkpoint data in live mode; preview mode has no fabricated checkpoint. Missing source identifiers from older responses remain explicitly labeled.
- **Presentation:** the Present control (or `P`) enlarges case details, assessments and evidence while hiding secondary controls. Use `1`–`4` to select animals; arrow keys navigate in presentation mode; `Escape` exits. Shortcuts do not intercept form entry. Dialogs trap focus, restore the triggering control, and remain open during an in-flight save.

Browser coverage includes preview and live-contract flows, sequential requests, text comparison filters, source highlighting, evidence expansion, correction confirmation after simulated 61- and 119-second waits, presentation shortcuts, reduced motion, and all three target viewport sizes. API contract tests simulate responses and do not establish that a local persistent-memory engine is running.

The source-provenance integration is validated against `987321d`: tests cover two distinct sources recalled from Leo without collapsing their lessons, source IDs in connections and correction receipts, and `/why` loading, success, 503, retry, malformed data, verbatim multiline evidence, and mobile overflow. These are controlled API contract tests; they do not establish that the backend or its Entire checkpoint dataset is running locally.

## Location-aware assessment

The selected animal's **Current Location** field accepts free text (up to the backend's 100-character limit), with `Kennel 4` as a placeholder rather than a prefilled fact. Each animal keeps its own location draft for this page session. Presentation mode retains the editable field. Leading/trailing whitespace is trimmed when sending; a blank location is sent as `null`.

Both sequential comparison requests share the same snapshotted location, and single assessments include it too. Editing location clears the previous results and evidence; editing is disabled while requests are running. Preview fixtures remain static and do not perform location-aware retrieval.

The backend has no typed environmental-hazard flag. Live recalled sources that explicitly mention the entered location in their lesson or relevance receive a prominent location-context treatment, showing the exact returned lesson, relevance and source ID. This is a case-insensitive, whitespace-normalized text match with letter/number boundaries, not a hazard classifier or a claim about current conditions. No environmental incident, repair status or memory response is supplied by the frontend. Other returned sources remain available without being labeled location-specific.

Tests verify identical locations in both comparison bodies, arbitrary free-text locations, single memory-on/off requests, blank values, presentation visibility, per-animal drafts, result invalidation, and source-linked location emphasis only after matching API evidence is returned. Existing correction, provenance and `/why` coverage remains in place.

## Display name

Sophie is the frontend display name for backend dog ID `sora`. Presentation labels and assessment prose apply that alias without mutating API data or request identifiers. Source identifiers, quoted historical lessons and relevance, correction evidence and raw checkpoint evidence remain verbatim, including any historical use of Sora. The interface labels histories as fictional and portraits as illustrative; name-use permission is marked unconfirmed until permission is actually obtained.
