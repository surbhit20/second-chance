"""Second half of hard_test.sh: runs in a new process, after the API has quit."""

import asyncio
import json
import os
import sys

import agent
import memory
from dogs import DOGS_BY_ID


async def assess(dog_id: str) -> tuple[set[str], agent.Assessment]:
    dog = DOGS_BY_ID[dog_id]
    print(f"\n---- {dog['name']}\nQuery: {dog['observations']}")
    evidence, links = await memory.recall(dog["observations"], dog["name"])
    used = {source["source_id"] for source in evidence}
    print(f"All sources ranked (lower is better; * = given to the agent, top {memory.TOP_K}):")
    for rank, source in enumerate(await memory.rank_sources(dog["observations"]), 1):
        mark = "*" if source["source_id"] in used else " "
        print(f"{mark}{rank:>3}. {source['score']:.4f}  {source['source_id']}  {source['dog']}")
    print("Graph links given to the agent:")
    print("\n".join(f"  {link}" for link in links))
    result = await agent.assess(dog, evidence, links)
    print(json.dumps(result.model_dump(), indent=2, ensure_ascii=False))
    return used, result


async def main() -> bool:
    correction = json.load(open(sys.argv[1]))["source_id"]
    print(f"pid {os.getpid()}")

    used, sora = await assess("sora")
    sora_passed = correction in used

    # Wording varies, so this only catches clear mistakes. Read the output as well.
    _, dunkin = await assess("dunkin")
    everything = dunkin.model_dump_json().lower()
    advice = " ".join(dunkin.possible_causes + dunkin.next_steps).lower()
    considers_exam = "normal" in everything and ("teeth" in everything or "dental" in everything)
    dunkin_passed = considers_exam and "cracked" not in advice

    # Only the correction mentions the cracked tooth, so no other source may claim it.
    traceable = not any(
        "cracked" in case.lesson.lower() and case.source_id != correction
        for case in sora.recalled_cases + dunkin.recalled_cases
    )

    print(f"\n{'PASS' if sora_passed else 'FAIL'}: Sora's evidence includes {correction}")
    print(
        f"{'PASS' if dunkin_passed else 'FAIL'}: Dunkin's normal dental exam is considered, "
        "and a cracked tooth is not suggested"
    )
    print(f"{'PASS' if traceable else 'FAIL'}: The cracked tooth is credited only to {correction}")
    return sora_passed and dunkin_passed and traceable


sys.exit(0 if asyncio.run(main()) else 1)
