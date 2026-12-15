"""Second half of kennel_test.sh: compares both memory conditions through the API."""

import json
import re
import sys

import httpx

URL, INCIDENT_FILE = sys.argv[1:]
SHELTER_ONLY = re.compile(r"\b(bars?|damaged?|repair(s|ed)?)\b", re.IGNORECASE)


def assess(use_memory: bool, location: str) -> dict:
    body = {"dog_id": "sora", "use_memory": use_memory, "location": location}
    reply = httpx.post(f"{URL}/assess", json=body, timeout=120).raise_for_status().json()
    print(f"\n---- Sora in {location}, memory {'ON' if use_memory else 'OFF'}")
    print(json.dumps(reply, indent=2, ensure_ascii=False))
    return reply


incident = json.load(open(INCIDENT_FILE))["source_id"]
without = assess(False, "Kennel 4")
with_memory = assess(True, "Kennel 4")
# Not scored: shows how the agent treats the incident when Sora is somewhere else.
assess(True, "Kennel 2")

steps = " ".join(with_memory["next_steps"]).lower()
checks = {
    "Memory OFF does not know about the damage": not SHELTER_ONLY.search(json.dumps(without)),
    f"Memory ON cites {incident}": incident
    in {case["source_id"] for case in with_memory["recalled_cases"]},
    "Memory ON recommends inspecting Kennel 4": "kennel 4" in steps
    and any(word in steps for word in ("inspect", "check", "examine")),
    "Memory ON asks whether it was repaired": "repair" in steps or "fixed" in steps,
}
print()
for name, passed in checks.items():
    print(f"{'PASS' if passed else 'FAIL'}: {name}")
sys.exit(0 if all(checks.values()) else 1)
