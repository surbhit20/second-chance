"""Demo dogs and their source records.

PLACEHOLDER WORDING: the notes hold only facts the team has stated so far. Replace the
`text` values with the original shelter notes, then rebuild the baseline (see README).
"""

SOURCES = [
    {"id": "record:tofu", "dog": "Tofu", "kind": "Adoption record",
     "text": "Adopted by a family with a toddler and later returned after guarding food "
             "around the toddler."},
    {"id": "note:tofu-vet", "dog": "Tofu", "kind": "Vet note",
     "text": "Vet exam ruled out pain as the cause of the food guarding."},
    {"id": "record:dunkin", "dog": "Dunkin", "kind": "Adoption record",
     "text": "Waiting for adoption. A family with a toddler is interested."},
    {"id": "note:dunkin-foster", "dog": "Dunkin", "kind": "Foster note",
     "text": "Stiffens over the bowl and growls when a child comes near during meals."},
    {"id": "note:dunkin-vet", "dog": "Dunkin", "kind": "Vet note",
     "text": "Dental exam was normal."},
    {"id": "record:leo", "dog": "Leo", "kind": "Adoption record",
     "text": "Waiting for adoption."},
    {"id": "note:leo-foster", "dog": "Leo", "kind": "Foster note",
     "text": "Growls while eating and has difficulty chewing."},
    {"id": "record:sora", "dog": "Sora", "kind": "Adoption record",
     "text": "Waiting for adoption."},
    {"id": "note:sora-foster", "dog": "Sora", "kind": "Foster note",
     "text": "Growls while eating and shows discomfort when eating kibble."},
]


def _dog(name: str) -> dict:
    own = [source for source in SOURCES if source["dog"] == name]
    return {
        "id": name.lower(),
        "name": name,
        "story": next(s["text"] for s in own if s["kind"] == "Adoption record"),
        "observations": " ".join(
            f"{s['kind']}: {s['text']}" for s in own if s["kind"] != "Adoption record"
        ),
    }


DOGS = [_dog(name) for name in ("Tofu", "Dunkin", "Leo", "Sora")]
DOGS_BY_ID = {dog["id"]: dog for dog in DOGS}
