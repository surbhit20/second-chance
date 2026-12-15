"""Persistent shelter memory: a Cognee knowledge graph stored under .cognee/.

Every adoption record, foster or vet note, and human correction is stored as its own
document with a source ID. Sources that report the same signal share one Signal node:
    FN-003 (Sora) -> "discomfort while eating" <- COR-001 (Leo) -> cracked tooth

Commands (stop the API first: the graph database allows one process at a time):
    python memory.py load              load all records and notes, plus the Entire checkpoint
    python memory.py recall "<text>"   print every source, ranked for the text
    python memory.py graph             write graph.html, a picture of the memory

Set SHELTER_STORAGE to a folder to use separate storage, for example for tests.
"""

import asyncio
import os
import re
import sys
from pathlib import Path
from typing import Annotated

import cognee  # loads .env on import
from cognee import SearchType
from cognee.infrastructure.engine import DataPoint, Dedup, Embeddable

from dogs import SOURCES

if os.environ.get("SHELTER_STORAGE"):
    _root = Path(os.environ["SHELTER_STORAGE"]).resolve()
    cognee.config.system_root_directory(str(_root / "system"))
    cognee.config.data_root_directory(str(_root / "data"))

DATASET = "shelter_cases"
TOP_K = 4


class Signal(DataPoint):
    """A behaviour staff can observe. Shared by every source that reports it."""

    name: Annotated[str, Dedup(), Embeddable()]


class Cause(DataPoint):
    name: Annotated[str, Dedup(), Embeddable()]


class Outcome(DataPoint):
    name: Annotated[str, Dedup(), Embeddable()]


class Dog(DataPoint):
    name: Annotated[str, Dedup(), Embeddable()]


class Source(DataPoint):
    """One record, note or correction. Its name is the source ID."""

    name: Annotated[str, Dedup(), Embeddable()]
    about: Dog
    reports_signal: list[Signal] = []
    confirmed_cause: list[Cause] = []
    ruled_out_cause: list[Cause] = []
    led_to: list[Outcome] = []


RELATIONS = ("reports_signal", "confirmed_cause", "ruled_out_cause", "led_to")

EXTRACTION_PROMPT = """Extract the one source document below.
- name: copy the Source ID exactly.
- about: the dog named on the Dog line.
- reports_signal: observable behaviours of that dog, as short lowercase names. Name what was
  seen, not why. Where they apply, use exactly these names: "tension around food",
  "tension around children", "discomfort while eating".
- confirmed_cause: only causes the text says were found or confirmed for that dog.
- ruled_out_cause: only causes the text says were ruled out for that dog.
- led_to: how a completed adoption ended, if stated. Empty for placement requests.
Leave a list empty when the text does not state it. Never add facts."""


def to_document(source: dict) -> str:
    parts = [f"Source ID: {source['id']}", f"Dog: {source['dog']}", f"Type: {source['kind']}"]
    parts += [source[key] for key in ("story", "observations", "correction") if key in source]
    return "\n".join(parts)


async def remember_sources(sources: list[dict], self_improvement: bool = False) -> None:
    """Save each source as its own document. Raises if Cognee fails to store them."""
    await cognee.remember(
        [to_document(source) for source in sources],
        dataset_name=DATASET,
        graph_model=Source,
        custom_prompt=EXTRACTION_PROMPT,
        self_improvement=self_improvement,
    )


async def count_documents(dataset_name: str = DATASET) -> int:
    for dataset in await cognee.datasets.list_datasets():
        if dataset.name == dataset_name:
            return len(await cognee.datasets.list_data(dataset.id))
    return 0


def _unwrap(results: list) -> list:
    """With access control on, Cognee groups results by dataset."""
    items = []
    for result in results:
        found = result.get("search_result", result) if isinstance(result, dict) else result
        items.extend(found if isinstance(found, list) else [found])
    return items


async def search_chunks(query: str, dataset_name: str, top_k: int) -> list[dict]:
    """Stored text ranked by similarity. The score is a distance, so lower is better."""
    return _unwrap(
        await cognee.search(
            query, query_type=SearchType.CHUNKS, datasets=[dataset_name], top_k=top_k
        )
    )


def _field(text: str, name: str) -> str:
    match = re.search(rf"^{name}: (.+)$", text, re.MULTILINE)
    return match.group(1).strip() if match else ""


async def rank_sources(query: str) -> list[dict]:
    """Every stored source, best match first."""
    chunks = await search_chunks(query, DATASET, top_k=100)
    return [
        {
            "source_id": _field(chunk["text"], "Source ID"),
            "dog": _field(chunk["text"], "Dog"),
            "score": chunk["score"],
            "text": chunk["text"],
        }
        for chunk in sorted(chunks, key=lambda chunk: chunk["score"])
    ]


async def recall_links(query: str) -> list[str]:
    """Graph links near the query, such as 'FN-002 --[reports_signal]--> y'."""
    context = _unwrap(
        await cognee.search(
            query,
            query_type=SearchType.GRAPH_COMPLETION,
            datasets=[DATASET],
            # High enough to keep every link; lower values drop confirmed causes.
            top_k=300,
            only_context=True,
        )
    )
    lines = "\n".join(str(part) for part in context).splitlines()
    links = [line.split("  (")[0] for line in lines]
    return [link for link in links if any(f"--[{name}]-->" in link for name in RELATIONS)]


def same_place(a: str | None, b: str | None) -> bool:
    """True for the same place name, ignoring case, spaces and punctuation."""
    a, b = (re.sub(r"[\W_]+", "", name or "").casefold() for name in (a, b))
    return bool(a) and a == b


def without_location(source: dict) -> dict | None:
    """The part of a source that applies anywhere, or None if it is only about a place."""
    lesson = _field(source["text"], "Lesson")
    if not lesson:
        return None
    before_correction = source["text"].split("\nCorrection: ")[0]
    return {**source, "text": f"{before_correction}\nLesson: {lesson}"}


async def recall(
    query: str, dog: str, location: str | None = None
) -> tuple[list[dict], list[str]]:
    """The best sources for a query and the graph links between them.

    The dog's own records and notes are left out: both assessments already get them as dog
    details. Corrections about the dog are kept.

    A hazard tied to a place is passed on only when this dog is in that place. Elsewhere, or
    when the location is unknown, only the source's general lesson is used. Matching hazards
    come on top of the TOP_K general sources, so they never push out behavioural lessons.
    """
    if not await count_documents():
        return [], []
    own = {s["id"] for s in SOURCES if s["dog"] == dog}
    general, local, reduced = [], [], set()
    for source in await rank_sources(query):
        if source["source_id"] in own:
            continue
        place = _field(source["text"], "Location")
        if not place:
            general.append(source)
        elif same_place(place, location):
            local.append(source)
        elif trimmed := without_location(source):
            general.append(trimmed)
            reduced.add(source["source_id"])
    evidence = general[:TOP_K] + local[:TOP_K]
    # Links of a reduced source could still name the hazard, so they are left out too.
    ids = {source["source_id"] for source in evidence} - reduced
    links = [link for link in await recall_links(query) if link.split(" --[")[0] in ids]
    return evidence, links


async def _main(command: str, argument: str) -> None:
    if command == "load":
        import why

        await remember_sources(SOURCES)
        await why.remember_checkpoint()
        print(f"Shelter sources: {await count_documents()}")
        print(f"Entire checkpoints: {await count_documents(why.DATASET)}")
    elif command == "recall":
        for rank, source in enumerate(await rank_sources(argument), 1):
            print(f"{rank:>2}. {source['score']:.4f}  {source['source_id']}")
    elif command == "graph":
        await cognee.visualize_graph("graph.html", dataset=DATASET)
        print("Wrote graph.html")


if __name__ == "__main__":
    if len(sys.argv) < 2 or sys.argv[1] not in ("load", "recall", "graph"):
        sys.exit('usage: python memory.py load | recall "<text>" | graph')
    asyncio.run(_main(sys.argv[1], " ".join(sys.argv[2:])))
