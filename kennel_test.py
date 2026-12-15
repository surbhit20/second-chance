"""Second half of kennel_test.sh: compares both memory conditions through the API."""

import json
import re
import sys

import httpx

URL, INCIDENT_FILE = sys.argv[1:]
SHELTER_ONLY = re.compile(r"\b(bars?|damaged?|repair(s|ed)?)\b", re.IGNORECASE)


def assess(use_memory: bool, location: str | None) -> dict:
    body = {"dog_id": "sora", "use_memory": use_memory, "location": location}
    reply = httpx.post(f"{URL}/assess", json=body, timeout=120).raise_for_status().json()
    print(f"\n---- Sora in {location}, memory {'ON' if use_memory else 'OFF'}")
    print(json.dumps(reply, indent=2, ensure_ascii=False))
    return reply


incident = json.load(open(INCIDENT_FILE))["source_id"]
without = assess(False, "Kennel 4")
with_memory = assess(True, "Kennel 4")
elsewhere = assess(True, "Kennel 2")
unknown = assess(True, None)


def cited(reply: dict) -> set[str]:
    return {case["source_id"] for case in reply["recalled_cases"]}


def protects_child(reply: dict) -> bool:
    return any(word in " ".join(reply["next_steps"]).lower() for word in ("child", "5-year-old"))


steps = " ".join(with_memory["next_steps"]).lower()
checks = {
    "Memory OFF does not know about the damage": not SHELTER_ONLY.search(json.dumps(without)),
    f"Memory ON cites {incident}": incident in cited(with_memory),
    "Memory ON recommends inspecting Kennel 4": "kennel 4" in steps
    and any(word in steps for word in ("inspect", "check", "examine")),
    "Memory ON asks whether it was repaired": "repair" in steps or "fixed" in steps,
    "Kennel 2 gets no damage warning": not SHELTER_ONLY.search(json.dumps(elsewhere)),
    "Unknown location gets no damage warning": not SHELTER_ONLY.search(json.dumps(unknown)),
    "Kennel 2 still gets Leo's general lesson": "COR-001" in cited(elsewhere),
    "Child-safety steps in all four runs": all(
        map(protects_child, (without, with_memory, elsewhere, unknown))
    ),
}
print()
for name, passed in checks.items():
    print(f"{'PASS' if passed else 'FAIL'}: {name}")
sys.exit(0 if all(checks.values()) else 1)
