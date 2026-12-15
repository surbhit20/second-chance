"""Contract tests. OpenAI and Cognee are faked, so these are fast and free."""

import pytest
from fastapi.testclient import TestClient

import agent
import main
import memory
from dogs import SOURCES

CORRECTION = {
    "source_id": "COR-001",
    "dog": "Leo",
    "score": 0.4,
    "text": "Source ID: COR-001\nDog: Leo\nLesson: Check for dental pain.",
}


@pytest.fixture
def api(monkeypatch):
    calls = {"asked": [], "saved": []}

    async def ask(instructions, text, output):
        calls["asked"].append((instructions, text))
        if output is agent.Lesson:
            return agent.Lesson(lesson="Check for dental pain.")
        if output is agent.Answer:
            return agent.Answer(answer="So lessons reach other dogs.")
        case = {"lesson": "Check for dental pain.", "why_relevant": "Both growl while eating."}
        return agent.Assessment(
            summary="s", risks=["r"], possible_causes=["c"], next_steps=["n"],
            recalled_cases=[
                {"dog": "Leo", "source_id": "COR-001", **case},
                {"dog": "Leo", "source_id": "COR-999", **case},
                {"dog": "Tofu", "source_id": "COR-001", **case},
            ],
        )

    async def recall(query, dog):
        return [CORRECTION], ["COR-001 --[confirmed_cause]--> cracked tooth"]

    async def count(dataset_name=None):
        return len(SOURCES)

    async def save(sources, self_improvement=False):
        calls["saved"] += sources

    monkeypatch.setattr(agent, "_ask", ask)
    monkeypatch.setattr(memory, "recall", recall)
    monkeypatch.setattr(memory, "count_documents", count)
    monkeypatch.setattr(memory, "remember_sources", save)
    return TestClient(main.app), calls


def test_dogs_contract(api):
    dogs = api[0].get("/dogs").json()
    assert [d["id"] for d in dogs] == ["tofu", "dunkin", "leo", "sora"]
    assert all(set(d) == {"id", "name", "story", "observations"} for d in dogs)


def test_only_memory_differs_between_the_two_sora_runs(api):
    client, calls = api
    without = client.post("/assess", json={"dog_id": "sora", "use_memory": False}).json()
    with_memory = client.post("/assess", json={"dog_id": "sora", "use_memory": True}).json()

    (prompt_a, text_a), (prompt_b, text_b) = calls["asked"]
    assert prompt_a == prompt_b
    assert text_a.split("Shelter memory")[0] == text_b.split("Shelter memory")[0]
    assert "(empty)" in text_a and "cracked tooth" in text_b
    assert without["recalled_cases"] == []
    # Cases that do not trace to a recalled source are dropped.
    assert [c["source_id"] for c in with_memory["recalled_cases"]] == ["COR-001"]


def test_location_is_optional_and_given_to_both_runs(api):
    client, calls = api
    for use_memory in (False, True):
        body = {"dog_id": "sora", "use_memory": use_memory, "location": "Kennel 4"}
        assert client.post("/assess", json=body).status_code == 200
    client.post("/assess", json={"dog_id": "sora", "use_memory": False})

    with_location = [text.split("Shelter memory")[0] for _, text in calls["asked"]]
    assert with_location[0] == with_location[1]
    assert "Current location: Kennel 4" in with_location[0]
    assert "location" not in with_location[2]


def test_correction_is_saved_with_its_lesson(api):
    client, calls = api
    body = {"dog_id": "leo", "correction": "It was a cracked tooth."}
    reply = client.post("/corrections", json=body).json()
    assert reply["saved"] is True
    assert reply["lesson"] == "Check for dental pain."
    assert reply["source_id"] == calls["saved"][0]["id"] == "COR-001"
    assert "It was a cracked tooth." in memory.to_document(calls["saved"][0])


def test_original_observations_are_preserved(api):
    notes = {d["id"]: d["observations"] for d in api[0].get("/dogs").json()}
    assert "chews on one side" in notes["leo"]
    assert "comfortable eating soft food" in notes["sora"]
    assert "teeth normal" in notes["dunkin"]
    assert "no pain found" in notes["tofu"]


def test_corrections_are_not_seeded():
    assert [s["id"] for s in SOURCES] == [
        "AR-001", "AR-002", "AR-003", "AR-004", "FN-001", "FN-002", "FN-003"
    ]
    assert not any("cracked" in memory.to_document(s) for s in SOURCES)


def test_why_returns_the_checkpoint(api, monkeypatch):
    async def count(dataset_name=None):
        return 1

    async def search(question, dataset_name, top_k):
        return [{"text": "evidence", "score": 0.1}]

    monkeypatch.setattr(memory, "count_documents", count)
    monkeypatch.setattr(memory, "search_chunks", search)
    reply = api[0].get("/why").json()
    assert reply["answer"] == "So lessons reach other dogs."
    assert reply["source_id"] == f"entire:{reply['checkpoint_id']}"


@pytest.mark.parametrize(
    "origin, allowed",
    [
        ("http://localhost:3000", True),
        ("http://127.0.0.1:3000", True),
        ("http://localhost:5173", False),
        ("https://example.com", False),
    ],
)
def test_cors_allows_only_the_frontend(api, origin, allowed):
    headers = {"Origin": origin, "Access-Control-Request-Method": "POST",
               "Access-Control-Request-Headers": "content-type"}
    reply = api[0].options("/assess", headers=headers)
    assert reply.headers.get("access-control-allow-origin") == (origin if allowed else None)


def test_bad_requests_are_rejected(api):
    client, calls = api
    assert client.post("/assess", json={"dog_id": "nope", "use_memory": True}).status_code == 404
    assert client.post("/corrections", json={"dog_id": "leo", "correction": ""}).status_code == 422
    assert calls["saved"] == []
