from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

import agent
import memory
from dogs import DOGS, DOGS_BY_ID

app = FastAPI(title="Second Chance")
# Local hackathon demo with no cookies or logins, so any origin may call it.
app.add_middleware(
    CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"]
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


def find_dog(dog_id: str) -> dict:
    if dog_id not in DOGS_BY_ID:
        raise HTTPException(404, f"Unknown dog_id: {dog_id}")
    return DOGS_BY_ID[dog_id]


@app.get("/health")
async def health():
    return {"status": "ok", "memory_count": await memory.count_cases()}


@app.get("/dogs", response_model=list[Dog])
async def list_dogs():
    return DOGS


@app.post("/assess", response_model=agent.Assessment)
async def assess(request: AssessRequest):
    dog = find_dog(request.dog_id)
    recalled = await memory.recall_graph(dog["observations"]) if request.use_memory else ""
    return await agent.assess(dog, recalled)


@app.post("/corrections", response_model=CorrectionResponse)
async def correct(request: CorrectionRequest):
    dog = find_dog(request.dog_id)
    lesson = await agent.write_lesson(dog, request.correction)
    await memory.remember_case(
        dog=dog["name"],
        story=dog["story"],
        observations=f"{dog['observations']} Confirmed by a human: {request.correction}",
        lesson=lesson,
    )
    return {"saved": True, "lesson": lesson}
