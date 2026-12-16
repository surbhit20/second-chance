# Second Chance

## Remember the past. Protect the next.

**An AI memory system for animal shelters.** Second Chance brings past observations, adoption experiences and human corrections into the next animal's assessment—with inspectable evidence and a person making the final decision.

Built by **Sunny Rodrigues** and **Surbhith Prathik**.

[Three-minute demo](#three-minute-demonstration) · [Run locally](#run-locally) · [Evaluation](#what-we-verified) · [Security status](#security-status-and-snyk) · [Detailed technical documentation](docs/TECHNICAL.md)

![Second Chance's live casebook, illustrated animal index, complete-story narration and assessment actions](artifacts/preflight-presentation-fixed.png)

*Actual running application in presentation mode. Illustrations are fictional; backend connection and memory count reflect the captured session. The application code was tested at [`d76d50e`](https://github.com/surbhit20/second-chance/commit/d76d50e); subsequent submission work changes documentation only.*

## Why this matters

A growl is an observation. Understanding it requires context: what happened before, who was nearby, which findings were confirmed, and what remains unknown. Our product hypothesis is that those lessons should remain available beyond one assessment or agent session, without turning a previous animal's experience into a diagnosis for the next.

Research supports collecting context rather than treating a single behavioral test as a verdict:

- **Powell et al., 2021 — [Characterizing unsuccessful animal adoptions](https://pubmed.ncbi.nlm.nih.gov/33850258/):** a retrospective study of 23,932 records at one US shelter identified behavioral concerns and incompatibility with existing pets as common return reasons. This is one shelter's evidence, not a national return-rate estimate.
- **Association of Shelter Veterinarians, 2022 — [Guidelines for Standards of Care in Animal Shelters](https://www.aspcapro.org/sites/default/files/2023-05/asvguidelinessecondedition-2022.pdf):** assessment should combine behavioral history with objective observations across interactions and communicate that information through the animal's record.
- **ASPCA — [Position Statement on Shelter Dog Behavior Assessments](https://www.aspca.org/about-us/aspca-policy-and-position-statements/position-statement-shelter-dog-behavior-assessments):** gather broad behavioral information; a dog's behavior in an isolated assessment should not be treated as a reliable prediction of behavior in a home.

These references motivate the design. They do **not** validate this prototype, demonstrate fewer returns, or establish a clinical or placement benefit. References were verified for this submission; no separate original team research bibliography was available at publication.

## Four animals. A shared casebook.

<table>
<tr>
<td align="center"><img src="public/dogs/tofu.webp" width="180" alt="Illustration of Tofu"><br><strong>Tofu</strong></td>
<td align="center"><img src="public/dogs/dunkin.webp" width="180" alt="Illustration of Dunkin"><br><strong>Dunkin</strong></td>
<td align="center"><img src="public/dogs/leo.webp" width="180" alt="Illustration of Leo"><br><strong>Leo</strong></td>
<td align="center"><img src="public/dogs/sophie.webp" width="180" alt="Illustration of Sophie"><br><strong>Sophie</strong></td>
</tr>
</table>

Select an animal to read its actual case observations and placement context. **Assess animal** returns one full-width, memory-enabled recommendation. **Compare with and without memory** runs the same animal twice, sequentially, with the same location. **Practice demo** is explicitly labeled and never substituted for a failed **Live assessment** request.

### The signature experiment: Leo → Sophie

**One animal. Two possible futures.** Leo's fictional meal-related observations provide a previous case. In the evaluated correction scenario, a human records a veterinary finding for Leo; Cognee stores the reviewed lesson as a distinct source. After a process restart, Sophie's assessment can retrieve that experience through shared signals, with the actual source ID and relevance shown in the casebook.

The distinction matters: `FN-002` contains Leo's original observation; the dental correction belongs to `COR-001` in the evaluated scenario. The frontend never adds the correction to Sophie's initial record or relabels an observation as a confirmed medical finding. Sophie remains internal dog ID `sora`; historical evidence and source identifiers remain verbatim.

The final preflight snapshot contained **seven shelter sources**, with no reset or test correction submitted by the verification pass. A later read-only check during submission reported **nine sources**; current state may change as staff record approved findings, so use the live count rather than assuming a fixed dataset. **Do not assume Leo's later correction or a kennel incident is already stored.** The live preflight retrieved Leo's original `FN-002`, alongside other genuine sources. The eight-source correction/restart result below comes from the separate evaluated scenario. A source connection appears only when the API actually returns that source.

<details>
<summary>See a real live assessment and its source-linked evidence</summary>

![Live assessment showing actual returned recommendations, recalled cases and source evidence](artifacts/presentation-live-assessed.png)

This capture uses real backend responses, not fixture results. Model wording and retrieved sources can vary between requests.

</details>

## How it works

```mermaid
flowchart LR
  Staff["Shelter professional"] --> UI["React / Vite casebook"]
  UI --> API["FastAPI :8000"]
  API <--> Cognee["Cognee persistent graph + source documents"]
  API <--> OpenAI["OpenAI structured assessments and lessons"]
  UI -->|recording after Stop| API
  API <--> Deepgram["Deepgram Nova-3 transcription"]
  API <--> ElevenLabs["ElevenLabs story and recommendation audio"]
  Entire["Entire checkpoint + commit evidence"] -->|build decisions dataset| Cognee
  Snyk["Snyk security review: report pending"] -.-> Code["Source and dependencies"]
```

| Technology | Role | Verified status |
|---|---|---|
| **Cognee** | Persistent source documents and typed knowledge graph; related cases share observable signals. Location safeguards separate local hazards from general lessons. | Real recall and separate restart evaluations exercised. |
| **Entire** | Tracks development decisions and checkpoints. `/why` retrieves stored checkpoint evidence, with checkpoint ID, source ID and commit. | Real retrieval and remote checkpoint publication verified. |
| **Snyk** | Security review of source and dependencies; separate from runtime assessment. | **Unverified:** no Snyk scan artifact, finding IDs or authenticated scanner were available. Do not interpret this row as a completed integration or clean scan. |
| **Deepgram** | Nova-3 transcribes browser-recorded audio through a backend-only endpoint. | Real transcription API verified; physical microphone check remains incomplete. |
| **ElevenLabs** | Narrates complete case facts and actual returned recommendations with the configured voice and model. | Real audio generation and browser playback/pause/resume/stop verified. |
| **OpenAI** | Produces structured assessments, bounded lessons from approved corrections, and answers grounded in build evidence. | Real backend assessments and Cognee evaluations exercised. |

The [technical guide](docs/TECHNICAL.md) preserves the API contract, graph design, interaction decisions, location rules, test details and full evaluation history. Frontend code stays in `src/`; backend code uses the repository's Python modules. No provider credentials are sent to the browser.

## Voice to Memory, with a human in control

1. Open **Record a new finding** and choose **Record correction**, or type manually.
2. Browser `MediaRecorder` captures up to 60 seconds. **Stop recording** releases microphone tracks and sends audio to the local `/transcribe` endpoint, then Deepgram Nova-3.
3. The transcription enters the existing editable field. Staff review the wording, context and limits. **Transcription never saves automatically.**
4. Only **Submit human correction** calls `/corrections`. The form shows genuine elapsed seconds and waits up to 120 seconds. A receipt appears only after `saved: true`, displaying the backend's lesson and source ID.
5. A future assessment must actually retrieve the new source before the UI presents it as recalled memory. Confirmed storage alone is not proof of future recall.

**Listen to my story** narrates the animal's name, observations and placement history together. **Listen to recommendations** reads actual returned `next_steps`, not invented advice. Playback supports pause, resume and stop. Voice failure leaves manual input and visible text available. The animated waveform indicates activity; it is not an audio-level measurement.

## Run locally

Requirements: Git, Node.js/npm, Python 3.12, `uv`, provider accounts, and the [Entire CLI](https://entire.io) for checkpoint evidence. Use the configured OpenAI model and an ElevenLabs voice/model available to your account.

For a fresh checkout:

```sh
git clone https://github.com/surbhit20/second-chance.git
cd second-chance
npm ci
uv venv --python 3.12
uv pip install -r requirements.txt
# Entire checkpoint refs are separate from ordinary branch refs.
git fetch origin 'refs/entire/checkpoints/*:refs/entire/checkpoints/*'
```

Create an ignored `.env` beside `main.py`; replace placeholders locally, never in Git:

```dotenv
LLM_PROVIDER=openai
LLM_API_KEY=replace-with-your-openai-key
LLM_MODEL=replace-with-an-account-supported-openai-model
DATA_ROOT_DIRECTORY=/absolute/path/to/second-chance/.cognee/data
SYSTEM_ROOT_DIRECTORY=/absolute/path/to/second-chance/.cognee/system
DEEPGRAM_API_KEY=replace-with-your-deepgram-key
ELEVENLABS_API_KEY=replace-with-your-elevenlabs-key
ELEVENLABS_VOICE_ID=replace-with-your-accessible-voice-id
ELEVENLABS_MODEL_ID=replace-with-your-supported-model-id
```

`VITE_API_URL` optionally overrides the frontend API origin; its default is `http://127.0.0.1:8000`. It is a public URL, never a place for a secret. Never prefix provider keys with `VITE_`.

**Fresh, empty storage only:** before starting the API, `.venv/bin/python memory.py load` loads the fictional records and the historical Entire build checkpoint. This performs paid model operations and requires checkpoint access. It does not seed Leo's correction. **Skip initialization for an existing environment. Never run `reset.sh`, `demo.sh` or a second graph process against the recording database.**

Start only servers that are not already running, in separate terminals:

```sh
# Backend, from the folder containing main.py and the backend .env
.venv/bin/uvicorn main:app --host 127.0.0.1 --port 8000
```

```sh
# Frontend, from the folder containing package.json
npm run dev
```

Open **http://localhost:3000**. **Live assessment** is the default; verify the real backend status. Microphone access requires browser permission and a secure context such as localhost. CORS permits `localhost:3000` and `127.0.0.1:3000` only.

For the team's existing two-folder workspace, run the backend from `~/Workspace/second-chance-backend` and frontend from `~/Workspace/second-chance`. Keep the backend `.env` and its existing absolute storage paths intact. Starting voice services does not require resetting or reseeding Cognee.

## What we verified

Application code: **`d76d50e`**. Verification was performed December 15–16, 2026; this README does not claim new live evaluation runs.

| Check | Result and limits |
|---|---|
| Frontend regression suite | **23 passed**; includes assessment sequencing/location equality, source IDs, multiple sources per animal, `/why`, correction confirmation, voice lifecycle, cancellation, manual fallback and responsive geometry. Provider/recording contract tests use explicit doubles. |
| Production bundle | **`npm run build` passed** at the final application commit. |
| Backend contracts | **31 passed, 12 dependency deprecation warnings** in a fresh documentation-time run with separate test storage; providers and memory are controlled doubles, not a live persistence benchmark. |
| Real running app | Animal selection, full-width assessment, sequential comparison, returned evidence, `/why`, and narration controls exercised against the live services. No correction write was made. |
| Voice providers | ElevenLabs returned MP3 (HTTP 200); real Deepgram Nova-3 transcribed that generated audio (HTTP 200). This provider round-trip is **not** a physical-microphone test. |
| Layout | Screenshots inspected at 1440×900, 1920×1080 and 390×844; final presentation preflight also checked 1280×800 and 2560×1600. No horizontal overflow; a narrow-desktop heading overlap was fixed. Exact access to the presenter's Chrome window was unavailable. |
| Memory preservation | The preflight began and ended with **seven** shelter sources; no reset, test correction or server restart. |

### Persistent-memory evaluation — including failures

These small, fictional scenarios use separate storage and process restarts. They demonstrate prototype behavior, not clinical accuracy or improved adoption outcomes. Full version-by-version results are retained in [Evaluation results](docs/TECHNICAL.md#evaluation-results).

| Scenario | Latest recorded outcome | Important failure history |
|---|---|---|
| Leo correction → Sophie; Dunkin as a negative control | Merged submission evaluation: **1 run passed all 3 checks**. `COR-001` ranked fourth of eight sources. | An early output wrongly attributed the cracked tooth to `FN-002`; source-specific lesson constraints and attribution checks were added. |
| Location-specific kennel memory | Merged submission evaluation: **2 of 3 runs passed all 8 checks**. | The third stopped on a `/corrections` server error; cause unresolved. Earlier versions omitted the repair-status question and incorrectly transferred a Kennel 4 hazard to Kennel 2 in 2 of 4 unscored runs. |

A baseline model also recommended a dental check from Sophie's current observations. Memory's demonstrated contribution is the retrieved prior case and its source/limits—not an exclusive ability to suggest that check. The seven-source recording state does not reproduce an eight-source correction evaluation unless an approved correction is intentionally added.

Reproduce controlled tests without running destructive demo scripts:

```sh
npx playwright test       # existing frontend on port 3000
npm run build
.venv/bin/python -m pytest -q test_api.py test_voice.py
```

Known limitations include slow saves (11–34 seconds in historical full demo runs; up to 60 seconds anticipated by the UI), 15–22-second first recalls, untested scale beyond nine sources, model-dependent location extraction, and occasional unresolved correction failures. A source ID is attribution, not independent verification of its truth. Physical microphone recording on the presenter's hardware remains unverified; live correction persistence was intentionally not retested during preflight. No fabricated progress, diagnosis, outcome improvement or successful save is shown.

## Security status and Snyk

**No verified Snyk findings report is available in this submission at documentation time.** The report and original team bibliography were requested from Surbhith in the submission PR; no response had arrived at publication. No Snyk CLI/report was found in either checkout; GitHub's code-scanning query did not return an accessible analysis. This is not evidence of zero vulnerabilities. No vulnerability counts, severity ratings or remediation claims are invented.

Outstanding security work:

- Run authenticated **Snyk Code** and dependency scans, attach dated reports with finding IDs, triage results, and fix/retest affected dependencies. Example commands after installing and authenticating Snyk: `snyk code test` and `snyk test --all-projects`. These are proposed checks, not completed results.
- Add authentication/authorization, abuse controls and rate limiting before exposing this local prototype publicly. Localhost CORS is not authentication; provider-backed endpoints can incur costs.
- Define shelter-data access, retention, consent and provider-processing policies before using real case records or recordings. Current demos are fictional.
- Review model/prompt-injection resistance, privacy and source integrity. These are manual risk observations and remaining work, **not Snyk-reported findings**.

Implemented protections: backend-only provider keys in ignored `.env`, restricted local CORS, audio size/type validation, 120-second provider timeouts, sanitized provider errors, no automatic transcription saves, source-linked evidence, and location filtering. Outgoing application commits and Entire transcript history were scanned for configured secrets and common credential/private-key patterns before publication; documentation checkpoints receive the same review. This is a scoped credential check, not a security certification.

## Entire checkpoint evidence

The **Why were you built this way?** button calls `/why` and displays genuine build evidence stored in Cognee's separate `build_decisions` dataset:

- Historical graph design: checkpoint **`01M9XMT9VPAEEE47G76MYQ89MD`**, commit [`ff6a8fa`](https://github.com/surbhit20/second-chance/commit/ff6a8fa), source **`entire:01M9XMT9VPAEEE47G76MYQ89MD`**.
- Voice integrations: checkpoint **`01M9Y0Y40PWRKEVXYBMW6MMJ0R`**, commit [`6e82dff`](https://github.com/surbhit20/second-chance/commit/6e82dff).
- Presentation UX: checkpoint **`01M9Y2D5Y7424EWJT1E7GYH5VA`**, commit [`2426360`](https://github.com/surbhit20/second-chance/commit/2426360).
- Final tested fixes: checkpoint **`01M9Y2PGFX4HNXKN2XYPGQWMED`**, commit [`d76d50e`](https://github.com/surbhit20/second-chance/commit/d76d50e).

These four checkpoints are published in the repository's `refs/entire/checkpoints/…` refs. A documentation checkpoint is recorded separately on the submission commit. `/why` is evidence of an actual development decision; it does not claim to recall every new frontend checkpoint.

```sh
entire checkpoint explain 01M9XMT9VPAEEE47G76MYQ89MD
entire checkpoint explain 01M9Y2PGFX4HNXKN2XYPGQWMED
```

## Three-minute demonstration

Keep the existing servers and memory running. The timings below are a suggested recording plan, not measured latency guarantees. Select **Live assessment** and **Sophie**. Do not add a correction merely to prepare a recording. Allow actual requests to finish; timings vary.

| Time | Click and explain |
|---|---|
| 0:00–0:20 | Introduce “Remember the past. Protect the next.” Click **Listen to my story**; show that narration includes observations and placement context, then stop playback. |
| 0:20–0:55 | Click **Assess animal**. One memory-enabled recommendation fills the workspace. People still make the decision. |
| 0:55–1:35 | Click **Compare with and without memory**. Show genuine results for the same animal and location, rather than claiming a guaranteed improvement. |
| 1:35–2:05 | Click **Inspect recalled cases** or **Why this case?**. Show Leo → Sophie, the actual lesson, relevance and source ID. If `COR-001` is absent, do not call `FN-002` a veterinary correction. |
| 2:05–2:20 | Click **Listen to recommendations**, then stop. Narration uses returned next steps. |
| 2:20–2:40 | Open **Record a new finding**. Show speak/type options and required review. Use recording only after checking local microphone permission; close without submitting to preserve the existing sources. Explain that a reviewed save creates a source receipt. |
| 2:40–3:00 | Click **Why were you built this way?**, then **Inspect checkpoint evidence**. Show the real Entire checkpoint and commit. |

**Present** or `P` enlarges the active case and results while retaining assessment, location, voice, evidence and checkpoint controls. `1`–`4` selects animals; arrow keys navigate in presentation mode; `Esc` exits. If provider latency exceeds the recording budget, wait or edit the recording—never replace live failures with unlabelled fixtures.

## Team and responsible use

**Sunny Rodrigues** — frontend casebook, visual design, interaction and voice UX.

**Surbhith Prathik** — backend, persistent memory, assessment and graph retrieval.

All case histories and illustrations are **fictional or illustrative** and do not describe the actual pets. Animal-name permission has not been confirmed; no permission claim is made. Local illustration and font assets are retained; font licenses are included under `public/fonts/`.

Second Chance is a hackathon prototype supporting professional review. It does not diagnose animals, approve/reject adoption, or replace veterinary care or shelter judgment. A confirmed finding for Leo remains a possibility to investigate for Sophie, never a transferred diagnosis. **Humans make every final placement and care decision.**
