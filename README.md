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

- `GET /health`: connectivity probe on load, every 30 seconds, and on status click.
- `GET /dogs`: loaded when selecting live mode; fictional casebook context remains labeled as preview profile context.
- `POST /compare`: `{ dog_id }`, returns `without_memory` and `with_memory`.
- `POST /assess`: `{ dog_id, memory_enabled }`, via the single-condition action below the primary comparison action.
- `POST /corrections`: all five specified correction fields. Uses a 120-second timeout and displays actual elapsed seconds while saving. Saved confirmation requires an explicit `stored: true` response; unconfirmed saves preserve the form for review or retry.
- `GET /why`: live checkpoint recall in the design explanation dialog.

The primary **Run assessment** action compares both memory conditions. The toggle controls the additional single-condition action. All placement decisions remain with humans. The frontend does not claim to restart or persist an agent; the restart demonstration requires the backend to be restarted independently.

Portrait assets: Unsplash photo IDs `1552053831-71594a27632d`, `1587300003388-59208cc962cb`, `1583337130417-3346a1be7dee`, `1546527868-ccb7ee7dfa6a`. Fonts: Google Fonts DM Sans and Playfair Display, with local system fallbacks.

## Validation

```sh
npm run build
npx playwright test
```

Browser tests use the existing frontend server on port 3000. Screenshots are written to `artifacts/desktop.png`, `artifacts/mobile.png`, and `artifacts/desktop-assessed.png`.

Entire configurations and Git hooks are preserved. Commits create checkpoints via the existing Entire integration. No pushes or merges are performed as part of frontend development.
