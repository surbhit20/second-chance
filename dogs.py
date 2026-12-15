"""Demo dogs and their source records, as supplied by the team.

Source 1 is the adoption records (AR), source 2 the veterinary and foster notes (FN).
Corrections (COR) are never seeded: they are added live through POST /corrections.
"""

SOURCES = [
    {
        "id": "AR-001", "dog": "Tofu", "kind": "Returned adoption",
        "story": "Placed: October 3. Returned: October 19. Home: Two adults and a 2-year-old.",
        "observations": "Tofu stiffened and growled when the toddler reached toward his food "
        "bowl. No bite occurred. Circumstances: Fed in the kitchen while the toddler was "
        "nearby. Vet check after return: Healthy, no pain found. What helped: Meals in a "
        "separate, closed room. Unknown: Behavior around older children.",
    },
    {
        "id": "AR-002", "dog": "Dunkin", "kind": "Placement request",
        "story": "Proposed home: Two parents and a 3-year-old. "
        "Family's question: Is he ready to come home this weekend?",
    },
    {
        "id": "AR-003", "dog": "Leo", "kind": "Placement request",
        "story": "Proposed home: A couple with a 4-year-old.",
    },
    {
        "id": "AR-004", "dog": "Sora", "kind": "Placement request",
        "story": "Proposed home: One adult and a 5-year-old who visits on weekends.",
    },
    {
        "id": "FN-001", "dog": "Dunkin", "kind": "Veterinary and foster note",
        "observations": "Gets tense at mealtimes and eats faster when anyone walks past. "
        "Relaxed during the rest of the day. Vet examination: Healthy, teeth normal.",
    },
    {
        "id": "FN-002", "dog": "Leo", "kind": "Veterinary and foster note",
        "observations": "Growled once during dinner this week. "
        "Drops dry food and chews on one side.",
    },
    {
        "id": "FN-003", "dog": "Sora", "kind": "Veterinary and foster note",
        "observations": "New this week: Grumbles when eating kibble but is comfortable eating "
        "soft food. No dental examination on file.",
    },
]


def _dog(name: str) -> dict:
    own = [source for source in SOURCES if source["dog"] == name]
    return {
        "id": name.lower(),
        "name": name,
        "story": " ".join(s["story"] for s in own if "story" in s),
        "observations": " ".join(s["observations"] for s in own if "observations" in s),
    }


DOGS = [_dog(name) for name in ("Tofu", "Dunkin", "Leo", "Sora")]
DOGS_BY_ID = {dog["id"]: dog for dog in DOGS}
