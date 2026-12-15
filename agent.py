"""The two OpenAI calls: assess a dog, and turn a human correction into a lesson."""

from cognee.infrastructure.llm.config import get_llm_config
from openai import AsyncOpenAI
from pydantic import BaseModel

ASSESS_PROMPT = """You help animal shelter staff prepare for an adoption decision.
Humans always make the final decision, so never approve or reject an adoption.

You get one dog's details and a shelter memory section, which may be empty.
- summary: two sentences at most.
- risks: what could go wrong in a home, based on this dog's observations.
- possible_causes: what might explain the behaviour. These are possibilities, not diagnoses.
- next_steps: short, practical actions for staff.
- recalled_cases: past dogs from shelter memory that are relevant to this dog. Use one entry
  per source and copy its source_id exactly. In lesson, use only facts written in that
  one source, even if another source adds more about the same dog. Stay close to its words
  and keep any limits on when it applies. In why_relevant, name the
  signal the two dogs share, or the difference that matters. Leave this empty when shelter
  memory is empty, and never invent a past dog.

When shelter memory has relevant cases, let their lessons shape the causes and next steps.
A cause confirmed in one dog is only a possibility in another. If an exam has already
checked that cause for this dog, say so and weigh the exam before suggesting the cause. Keep every behavioural risk
open until staff have ruled it out for this dog. If a recalled case involved a hazard in a
place or piece of equipment this dog now uses, and no record says it was fixed, tell staff to
inspect it and find out whether it was fixed. A hazard in one place says nothing about another.
Keep each list to at most four short items."""

LESSON_PROMPT = """A shelter worker corrected an assessment of a dog.
Write the lesson staff should apply to other dogs, in one or two plain sentences.
Use only the dog's details and the correction. State the cause the worker confirmed, and
word it as something to check in similar dogs, not as a diagnosis for them. Keep every limit
the worker gave on when the lesson applies and when it does not.

Keep what is true of one place apart from what applies anywhere:
- lesson: the general lesson. It must make sense for a dog housed anywhere, so leave out the
  place and anything wrong with it. Empty if the correction is only about a place.
- location: only the name of the place, as written, if the correction ties a hazard or
  incident to one. Otherwise empty.
- location_hazard: what was wrong there and what it was linked to. Otherwise empty."""

WHY_PROMPT = """Answer a question about how this software was built, in two or three plain
sentences. Use only the session evidence. If it does not answer the question, say so."""


class RecalledCase(BaseModel):
    dog: str
    lesson: str
    why_relevant: str
    source_id: str


class Assessment(BaseModel):
    summary: str
    risks: list[str]
    possible_causes: list[str]
    next_steps: list[str]
    recalled_cases: list[RecalledCase]


class Lesson(BaseModel):
    lesson: str
    location: str
    location_hazard: str


class Answer(BaseModel):
    answer: str


def describe(dog: dict) -> str:
    text = f"Name: {dog['name']}\nStory: {dog['story']}\nObservations: {dog['observations']}"
    if dog.get("location"):
        text += f"\nCurrent location: {dog['location']}"
    return text


async def _ask(instructions: str, text: str, output: type[BaseModel]):
    # Same key and model that Cognee uses, so .env stays the only place to configure them.
    config = get_llm_config()
    async with AsyncOpenAI(api_key=config.llm_api_key, timeout=60) as client:
        response = await client.responses.parse(
            model=config.llm_model.removeprefix("openai/"),
            instructions=instructions,
            input=text,
            text_format=output,
        )
    if response.output_parsed is None:
        raise RuntimeError("The model returned no structured answer")
    return response.output_parsed


async def assess(dog: dict, evidence: list[dict], links: list[str]) -> Assessment:
    """Only the shelter memory section differs between runs with and without memory."""
    shelter_memory = "(empty)"
    if evidence:
        shelter_memory = "\n\n".join(source["text"] for source in evidence)
        shelter_memory += "\n\nLinks between sources\n" + "\n".join(links)
    text = f"Dog details\n{describe(dog)}\n\nShelter memory\n{shelter_memory}"
    result = await _ask(ASSESS_PROMPT, text, Assessment)
    # Keep only cases that trace back to a source that was really recalled.
    dogs_by_source = {source["source_id"]: source["dog"] for source in evidence}
    result.recalled_cases = [
        case for case in result.recalled_cases if dogs_by_source.get(case.source_id) == case.dog
    ]
    return result


async def write_lesson(dog: dict, correction: str) -> Lesson:
    text = f"Dog details\n{describe(dog)}\n\nCorrection\n{correction}"
    return await _ask(LESSON_PROMPT, text, Lesson)


async def explain(question: str, evidence: str) -> str:
    text = f"Question\n{question}\n\nSession evidence\n{evidence}"
    return (await _ask(WHY_PROMPT, text, Answer)).answer
