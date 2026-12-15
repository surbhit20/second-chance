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
