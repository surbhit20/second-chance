# Second Chance

An AI agent that helps animal shelters remember why adoptions failed, and apply those
lessons to other dogs. Humans always make the final adoption decision.

## Run the backend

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

Stop the API first: the graph database allows one process at a time.

- `./reset.sh` restores the clean demo memory, without Leo's correction.
- `./demo.sh` runs the full demo, including a restart, then resets.
- `./hard_test.sh` checks, in separate storage, that Leo's correction reaches Sora but does not mislead Dunkin.
- `./kennel_test.sh` checks, in separate storage, that a shelter-specific incident (a damaged
  bar in Kennel 4) is recalled after a restart for the next dog housed there.
- `.venv/bin/python -m pytest -q test_api.py` runs fast contract tests with no API calls.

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
- Recall has only been tested with up to 9 sources.
- Saving a correction took 11 to 34 seconds in full demo runs. The first recall after a start
  took about 15 to 22 seconds.
