"""Why the system was built this way, answered from a real Entire checkpoint in Cognee."""

import asyncio
import json
import subprocess

import cognee

import agent
import memory

DATASET = "build_decisions"
CHECKPOINT = "01M9XMT9VPAEEE47G76MYQ89MD"
COMMIT = "ff6a8fa"
DEFAULT_QUESTION = "Why does Second Chance use a knowledge graph to recall past dogs?"


def _run(*command: str) -> str:
    return subprocess.run(command, check=True, capture_output=True, text=True).stdout


def read_checkpoint() -> str:
    """The checkpoint's commit message and the agent's own words about memory design."""
    message = _run("git", "show", "-s", "--format=%s%n%b", COMMIT).strip()
    if CHECKPOINT not in message:
        raise RuntimeError(f"Commit {COMMIT} is not linked to checkpoint {CHECKPOINT}")
    notes = []
    transcript = _run("entire", "checkpoint", "explain", CHECKPOINT, "--transcript")
    for line in transcript.splitlines():
        entry = json.loads(line)
        if entry.get("type") != "assistant":
            continue
        for block in entry["message"]["content"]:
            text = block.get("text", "") if block.get("type") == "text" else ""
            about_memory = any(word in text.lower() for word in ("graph", "recall", "chunks"))
            if about_memory and ".env" not in text and len(text) < 900:
                notes.append(text)
    return (
        f"Source ID: entire:{CHECKPOINT}\nCheckpoint: {CHECKPOINT}\nCommit: {COMMIT}\n"
        f"Commit message:\n{message}\n\nAgent notes from the session:\n" + "\n\n".join(notes)
    )


async def remember_checkpoint() -> None:
    document = await asyncio.to_thread(read_checkpoint)
    await cognee.remember(document, dataset_name=DATASET, self_improvement=False)


async def explain(question: str) -> dict | None:
    """Answer from the stored checkpoint, or None when it has not been loaded."""
    if not await memory.count_documents(DATASET):
        return None
    chunks = await memory.search_chunks(question, DATASET, top_k=3)
    evidence = "\n\n".join(chunk["text"] for chunk in chunks)
    return {
        "question": question,
        "answer": await agent.explain(question, evidence),
        "source_id": f"entire:{CHECKPOINT}",
        "checkpoint_id": CHECKPOINT,
        "commit": COMMIT,
        "evidence": evidence,
    }
