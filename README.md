# Second Chance — shelter memory frontend

A React/Vite casebook for comparing shelter animal assessments with and without persistent memory. The four cases are fictional; dog photographs are illustrative Unsplash assets, downloaded locally so the portraits work without an image service.

## Run

```sh
npm install
npm run dev
```

Preview: http://localhost:3000. The server uses strict port 3000. `npm run build` creates the production bundle.

## Backend integration

Default API origin: `http://127.0.0.1:8000`. Set `VITE_API_URL` to override. Backend must allow the frontend origin through CORS. Frontend code lives exclusively in `src/`; no backend files are created or modified.

The interface starts in **Preview fixtures** mode. These are static, explicitly labeled demonstrations, not model output or actual persistent-memory retrieval. Preview corrections are not persisted and do not alter fixture evidence. Switching to **Live API** never silently substitutes fixtures on request failure.

API compatibility is based on the inspected backend commit `ff6a8fa` on `origin/feature/memory-engine`. That branch has not been merged or modified. In a separate backend checkout with its dependencies and environment configured, the startup module is `main:app`:

```sh
uvicorn main:app --host 127.0.0.1 --port 8000
```

- `GET /health`: reads `status` and the actual `memory_count`; probes on load, every 30 seconds, and on status click. Unavailable counts are not fabricated.
- `GET /dogs`: array of `{ id, name, story, observations }`. Live mode displays backend stories and observations, with illustrative local portraits. Failed loading disables live assessments.
- `POST /assess`: `{ dog_id, use_memory }`. Comparison calls this sequentially, first `false`, then `true`, for compatibility with the local graph database. There is no `/compare` request. A completed baseline remains visible if the memory-enabled call fails.
- Assessments display the returned `summary`, `risks`, `possible_causes`, `next_steps`, and `recalled_cases`. Recalled cases display `dog`, `lesson`, and `why_relevant` verbatim. The API supplies no source identifiers, recall status, duration, or human-review status; these are not invented. Human judgment remains an interface policy.
- `POST /corrections`: `{ dog_id, correction }`. The form collects a human correction, uses a 120-second timeout, and displays actual elapsed seconds. Saved confirmation requires `saved: true`; the returned `lesson` is shown. Unconfirmed saves preserve the form. Assessment requests also allow 120 seconds because recall and model generation can be slow.
- `GET /why` is not implemented in this backend. The button opens an explicit unavailable state and makes no endpoint request or checkpoint claim.

The primary **Run assessment** action compares both memory conditions. The toggle controls the additional single-condition action. All placement decisions remain with humans. The frontend does not claim to restart or persist an agent; the restart demonstration requires the backend to be restarted independently.

Portrait assets: Unsplash photo IDs `1552053831-71594a27632d`, `1587300003388-59208cc962cb`, `1583337130417-3346a1be7dee`, `1546527868-ccb7ee7dfa6a`. Fonts: Google Fonts DM Sans and Playfair Display, with local system fallbacks.

## Validation

```sh
npm run build
npx playwright test
```

Browser tests use the existing frontend server on port 3000. Screenshots are written to `artifacts/desktop.png`, `artifacts/mobile.png`, and `artifacts/desktop-assessed.png`.

Entire configurations and Git hooks are preserved. Commits create checkpoints via the existing Entire integration. No pushes or merges are performed as part of frontend development.
