"""Contract tests. OpenAI and Cognee are faked, so these are fast and free."""

import pytest
from fastapi.testclient import TestClient

import agent
import main
import memory

LEO_MEMORY = "Dog: Leo\nLesson: Check for dental pain.\nLeo --[confirmed_cause]--> cracked tooth"


@pytest.fixture
def api(monkeypatch):
    calls = {"asked": [], "saved": []}

    async def ask(instructions, text, output):
        calls["asked"].append((instructions, text))
        if output is agent.Lesson:
            return agent.Lesson(lesson="Check for dental pain.")
        case = {"lesson": "Check for dental pain.", "why_relevant": "Both growl while eating."}
        return agent.Assessment(
            summary="s", risks=["r"], possible_causes=["c"], next_steps=["n"],
            recalled_cases=[{"dog": "Leo", **case}, {"dog": "Invented", **case}],
        )

    async def recall(query):
        return LEO_MEMORY

    async def save(**case):
        calls["saved"].append(case)

    monkeypatch.setattr(agent, "_ask", ask)
    monkeypatch.setattr(memory, "recall_graph", recall)
    monkeypatch.setattr(memory, "remember_case", save)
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
    assert text_a.replace("(empty)", LEO_MEMORY) == text_b
    assert without["recalled_cases"] == []
    # A past dog that is not in memory is dropped.
    assert [c["dog"] for c in with_memory["recalled_cases"]] == ["Leo"]


def test_correction_is_saved_with_its_lesson(api):
    client, calls = api
    body = {"dog_id": "leo", "correction": "It was a cracked tooth."}
    assert client.post("/corrections", json=body).json() == {
        "saved": True,
        "lesson": "Check for dental pain.",
    }
    assert calls["saved"][0]["dog"] == "Leo"
    assert "cracked tooth" in calls["saved"][0]["observations"]


def test_bad_requests_are_rejected(api):
    client, calls = api
    assert client.post("/assess", json={"dog_id": "nope", "use_memory": True}).status_code == 404
    assert client.post("/corrections", json={"dog_id": "leo", "correction": ""}).status_code == 422
    assert calls["saved"] == []
