"""Sample dogs for the demo."""

DOGS = [
    {
        "id": "tofu",
        "name": "Tofu",
        "story": "Adopted by a family with a toddler and later returned.",
        "observations": "Guarded food around the toddler.",
    },
    {
        "id": "dunkin",
        "name": "Dunkin",
        "story": "Waiting for adoption. A family with a toddler is interested.",
        "observations": "Stiffens over the bowl and growls when a child comes near during meals.",
    },
    {
        "id": "leo",
        "name": "Leo",
        "story": "Waiting for adoption.",
        "observations": "Growls while eating.",
    },
    {
        "id": "sora",
        "name": "Sora",
        "story": "Waiting for adoption.",
        "observations": "Growls while eating.",
    },
]

DOGS_BY_ID = {dog["id"]: dog for dog in DOGS}
