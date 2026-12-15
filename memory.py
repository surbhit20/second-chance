"""Persistent shelter memory: a Cognee knowledge graph stored under .cognee/.

Dogs that show the same signal share one Signal node, so recall can walk
    new dog -> shared signal -> past dog -> confirmed cause / outcome

Commands (stop the API first: the graph database allows one process at a time):
    python memory.py load     load past cases (Tofu)
    python memory.py recall   recall Tofu from a fresh process
    python memory.py graph    write graph.html, a picture of the memory
    python memory.py reset    erase shelter memory before a new demo run
"""

import asyncio
import sys
from typing import Annotated

import cognee  # loads .env on import
from cognee import SearchType
from cognee.infrastructure.engine import DataPoint, Dedup, Embeddable

DATASET = "shelter_cases"

PAST_CASES = [
    {
        "dog": "Tofu",
        "story": "Tofu was adopted by a family with a toddler and later returned.",
        "observations": "Guarded food around the toddler.",
        "lesson": "Food guarding around a toddler led to a failed adoption. "
        "Assess food guarding before placing a dog with young children.",
    }
]


class Signal(DataPoint):
    """A behaviour staff can observe. Shared by every dog that shows it."""

    name: Annotated[str, Dedup(), Embeddable()]


class Cause(DataPoint):
    """A cause a human has confirmed."""

    name: Annotated[str, Dedup(), Embeddable()]


class Outcome(DataPoint):
    """What happened to the adoption."""

    name: Annotated[str, Dedup(), Embeddable()]


class Dog(DataPoint):
    name: Annotated[str, Dedup(), Embeddable()]
    lesson: Annotated[str, Embeddable()]
    showed_signal: list[Signal] = []
    confirmed_cause: list[Cause] = []
    led_to: list[Outcome] = []


EXTRACTION_PROMPT = """Extract the one dog described in this shelter record.
- lesson: copy the Lesson line exactly.
- showed_signal: observable behaviours, as short lowercase names. Name what was seen,
  not why. If the dog growls, stiffens or guards at meals or near food, include
  exactly "tension around food". If a child was involved, include exactly
  "tension around children".
- confirmed_cause: only causes the record says a human confirmed. Otherwise empty.
- led_to: what happened to the adoption, if stated. Otherwise empty.
Never add facts that are not in the record."""


async def remember_case(dog: str, story: str, observations: str, lesson: str) -> None:
    """Save one case to the graph. Raises if Cognee fails to store it."""
    await cognee.remember(
        f"Dog: {dog}\nStory: {story}\nObservations: {observations}\nLesson: {lesson}",
        dataset_name=DATASET,
        graph_model=Dog,
        custom_prompt=EXTRACTION_PROMPT,
        self_improvement=False,
    )


async def _dataset_id():
    for dataset in await cognee.datasets.list_datasets():
        if dataset.name == DATASET:
            return dataset.id
    return None


async def count_cases() -> int:
    dataset_id = await _dataset_id()
    return len(await cognee.datasets.list_data(dataset_id)) if dataset_id else 0


async def recall_graph(query: str) -> str:
    """Return the part of the graph related to the query, as text. No LLM answer."""
    if not await count_cases():
        return ""
    results = await cognee.search(
        query,
        query_type=SearchType.GRAPH_COMPLETION,
        datasets=[DATASET],
        top_k=15,
        only_context=True,
    )
    return "\n".join(str(r["search_result"] if isinstance(r, dict) else r) for r in results)


async def _main(command: str) -> None:
    if command == "load":
        for case in PAST_CASES:
            await remember_case(**case)
        print(f"Cases in memory: {await count_cases()}")
    elif command == "recall":
        print(await recall_graph("A dog stiffens and growls when a child comes near its bowl"))
    elif command == "graph":
        await cognee.visualize_graph("graph.html", dataset=DATASET)
        print("Wrote graph.html")
    elif command == "reset":
        if await _dataset_id():
            await cognee.forget(dataset=DATASET)
        print(f"Cases in memory: {await count_cases()}")


if __name__ == "__main__":
    if len(sys.argv) != 2 or sys.argv[1] not in ("load", "recall", "graph", "reset"):
        sys.exit("usage: python memory.py load|recall|graph|reset")
    asyncio.run(_main(sys.argv[1]))
