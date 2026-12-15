from uuid import uuid4

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

import agent
import memory
import why
from dogs import DOGS, DOGS_BY_ID

app = FastAPI(title="Second Chance")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)


class Dog(BaseModel):
    id: str
    name: str
    story: str
    observations: str


class AssessRequest(BaseModel):
    dog_id: str
    use_memory: bool


class CorrectionRequest(BaseModel):
    dog_id: str
    correction: str = Field(min_length=1)


class CorrectionResponse(BaseModel):
    saved: bool
    lesson: str
    source_id: str


class WhyResponse(BaseModel):
    question: str
    answer: str
    source_id: str
    checkpoint_id: str
    commit: str
    evidence: str


def find_dog(dog_id: str) -> dict:
    if dog_id not in DOGS_BY_ID:
        raise HTTPException(404, f"Unknown dog_id: {dog_id}")
    return DOGS_BY_ID[dog_id]


@app.get("/health")
async def health():
    return {"status": "ok", "memory_count": await memory.count_documents()}


@app.get("/dogs", response_model=list[Dog])
async def list_dogs():
    return DOGS


@app.post("/assess", response_model=agent.Assessment)
async def assess(request: AssessRequest):
    dog = find_dog(request.dog_id)
    evidence, links = [], []
    if request.use_memory:
        evidence, links = await memory.recall(dog["observations"], dog["name"])
    return await agent.assess(dog, evidence, links)


@app.post("/corrections", response_model=CorrectionResponse)
async def correct(request: CorrectionRequest):
    dog = find_dog(request.dog_id)
    lesson = await agent.write_lesson(dog, request.correction)
    source_id = f"correction:{request.dog_id}-{uuid4().hex[:8]}"
    await memory.remember_sources(
        [
            {
                "id": source_id,
                "dog": dog["name"],
                "kind": "Human correction",
                "text": f"{dog['observations']}\nCorrection: {request.correction}\n"
                f"Lesson: {lesson}",
            }
        ]
    )
    return {"saved": True, "lesson": lesson, "source_id": source_id}


@app.get("/why", response_model=WhyResponse)
async def explain_why(question: str = why.DEFAULT_QUESTION):
    answer = await why.explain(question)
    if answer is None:
        raise HTTPException(503, "The Entire checkpoint is not in memory. Run memory.py load.")
    return answer
