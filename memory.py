"""Persistent shelter memory, stored in Cognee under .cognee/.

Try it across two separate processes:
    python memory.py store
    python memory.py recall
"""

import asyncio
import sys

import cognee  # loads .env on import
from cognee import SearchType

DATASET = "shelter_cases"

TOFU = {
    "dog": "Tofu",
    "story": "Tofu was adopted by a family with a toddler and later returned.",
    "lesson": "Tofu guarded food around the toddler, and the adoption failed because of it.",
}


async def remember_case(dog: str, story: str, lesson: str) -> None:
    """Save one case. Raises if Cognee fails to store it."""
    await cognee.remember(
        f"Dog: {dog}\nStory: {story}\nLesson: {lesson}",
        dataset_name=DATASET,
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


async def recall_cases(query: str, top_k: int = 3) -> list[str]:
    """Return the stored text of the most similar cases, best match first."""
    if not await count_cases():
        return []
    results = await cognee.search(
        query, query_type=SearchType.CHUNKS, datasets=[DATASET], top_k=top_k
    )
    chunks = []
    for result in results:
        # With access control on, Cognee groups chunks by dataset.
        found = result.get("search_result", result) if isinstance(result, dict) else result
        chunks.extend(found if isinstance(found, list) else [found])
    return [chunk["text"] for chunk in chunks]


async def _main(command: str) -> None:
    if command == "store":
        await remember_case(**TOFU)
        print(f"Stored. Cases in memory: {await count_cases()}")
    else:
        for text in await recall_cases("A dog stiffens and growls when a child comes near its bowl"):
            print(f"--- recalled\n{text}")


if __name__ == "__main__":
    if sys.argv[1:] not in (["store"], ["recall"]):
        sys.exit("usage: python memory.py store|recall")
    asyncio.run(_main(sys.argv[1]))
