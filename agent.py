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
- recalled_cases: past dogs from shelter memory that are relevant to this dog. Copy each
  dog's lesson as written. In why_relevant, name the signal the two dogs share. Leave this
  empty when shelter memory is empty, and never invent a past dog.

When shelter memory has relevant cases, let their lessons shape the causes and next steps.
A cause confirmed in one dog is only a possibility in another. Keep every behavioural risk
open until staff have ruled it out for this dog.
Keep each list to at most four short items."""

LESSON_PROMPT = """A shelter worker corrected an assessment of a dog.
Write the lesson staff should apply to other dogs, in one or two plain sentences.
Use only the dog's details and the correction. State the cause the worker confirmed, and
word it as something to check in similar dogs, not as a diagnosis for them."""


class RecalledCase(BaseModel):
    dog: str
    lesson: str
    why_relevant: str


class Assessment(BaseModel):
    summary: str
    risks: list[str]
    possible_causes: list[str]
    next_steps: list[str]
    recalled_cases: list[RecalledCase]


class Lesson(BaseModel):
    lesson: str


def describe(dog: dict) -> str:
    return f"Name: {dog['name']}\nStory: {dog['story']}\nObservations: {dog['observations']}"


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


async def assess(dog: dict, shelter_memory: str) -> Assessment:
    """Only shelter_memory differs between a run with memory and one without."""
    text = f"Dog details\n{describe(dog)}\n\nShelter memory\n{shelter_memory or '(empty)'}"
    result = await _ask(ASSESS_PROMPT, text, Assessment)
    # Drop any case that is not really in the recalled memory.
    result.recalled_cases = [
        case for case in result.recalled_cases if f"Dog: {case.dog}\n" in shelter_memory
    ]
    return result


async def write_lesson(dog: dict, correction: str) -> str:
    text = f"Dog details\n{describe(dog)}\n\nCorrection\n{correction}"
    return (await _ask(LESSON_PROMPT, text, Lesson)).lesson
