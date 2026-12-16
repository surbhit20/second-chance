import asyncio

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

import agent
import memory
import why
from voice import router as voice_router
from dogs import DOGS, DOGS_BY_ID, SOURCES

correction_lock = asyncio.Lock()

app = FastAPI(title="Second Chance")
app.include_router(voice_router)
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
    # Optional: where the dog is housed now, such as "Kennel 4".
    location: str | None = Field(default=None, max_length=100)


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
    query = dog["observations"]
    if request.location:
        dog = {**dog, "location": request.location}
        query += f" Current location: {request.location}."
    evidence, links = [], []
    if request.use_memory:
        evidence, links = await memory.recall(query, dog["name"], request.location)
    return await agent.assess(dog, evidence, links)


@app.post("/corrections", response_model=CorrectionResponse)
async def correct(request: CorrectionRequest):
    dog = find_dog(request.dog_id)
    lesson = await agent.write_lesson(dog, request.correction)
    correction = [f"Correction: {request.correction}", f"Lesson: {lesson.lesson}"]
    if lesson.location:
        correction += [
            f"Location: {lesson.location}",
            f"Location hazard: {lesson.location_hazard}",
        ]
    shown = " ".join(part for part in (lesson.lesson, lesson.location_hazard) if part)
    # One at a time, so two corrections never get the same number.
    async with correction_lock:
        number = await memory.count_documents() - len(SOURCES) + 1
        source_id = f"COR-{number:03d}"
        await memory.remember_sources(
            [
                {
                    "id": source_id,
                    "dog": dog["name"],
                    "kind": "Human correction",
                    "observations": dog["observations"],
                    # One line per field, so a line break in the text cannot add a field.
                    "correction": "\n".join(" ".join(line.split()) for line in correction),
                }
            ]
        )
    return {"saved": True, "lesson": shown, "source_id": source_id}


@app.get("/why", response_model=WhyResponse)
async def explain_why(question: str = why.DEFAULT_QUESTION):
    answer = await why.explain(question)
    if answer is None:
        raise HTTPException(503, "The Entire checkpoint is not in memory. Run memory.py load.")
    return answer
