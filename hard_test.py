"""Second half of hard_test.sh: runs in a new process, after the API has quit."""

import asyncio
import json
import os
import sys

import agent
import memory
from dogs import DOGS_BY_ID


async def main() -> bool:
    correction = json.load(open(sys.argv[1]))["source_id"]
    sora = DOGS_BY_ID["sora"]
    print(f"pid {os.getpid()}\nQuery: {sora['observations']}\n")

    evidence, links = await memory.recall(sora["observations"], sora["name"])
    used = {source["source_id"] for source in evidence}
    print(f"All sources ranked (lower distance is better; * = given to the agent, top {memory.TOP_K}):")
    for rank, source in enumerate(await memory.rank_sources(sora["observations"]), 1):
        mark = "*" if source["source_id"] in used else " "
        print(f"{mark}{rank:>3}. {source['score']:.4f}  {source['source_id']}")
    print("\nGraph links given to the agent:")
    print("\n".join(f"  {link}" for link in links))

    result = await agent.assess(sora, evidence, links)
    print("\nAssessment of Sora with memory:")
    print(json.dumps(result.model_dump(), indent=2, ensure_ascii=False))

    passed = correction in used
    print(f"\n{'PASS' if passed else 'FAIL'}: {correction} in the evidence: {passed}")
    print(f"Cited in recalled_cases: {correction in {c.source_id for c in result.recalled_cases}}")
    return passed


sys.exit(0 if asyncio.run(main()) else 1)
