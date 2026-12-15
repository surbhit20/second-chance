// Preview case facts mirror the fictional dogs in backend commit ff6a8fa.
// No correction is preloaded into an animal profile.
export const dogs = [
  {
    id: "tofu",
    name: "Tofu",
    case: "01",
    story: "Adopted by a family with a toddler and later returned.",
    observations: "Guarded food around the toddler.",
  },
  {
    id: "dunkin",
    name: "Dunkin",
    case: "02",
    story: "Waiting for adoption. A family with a toddler is interested.",
    observations:
      "Stiffens over the bowl and growls when a child comes near during meals.",
  },
  {
    id: "leo",
    name: "Leo",
    case: "03",
    story: "Waiting for adoption.",
    observations: "Growls while eating.",
  },
  {
    id: "sora",
    name: "Sophie",
    case: "04",
    story: "Waiting for adoption.",
    observations: "Growls while eating.",
  },
];
export function assessment(id, memory) {
  const medical = ["sora", "leo"].includes(id);
  const evidence = memory
    ? medical
      ? [
          {
            dog: "Leo",
            why_relevant: "Illustrative shared signal: meal-related growling.",
            lesson:
              "Meal-related growling was associated with dental pain. Similar symptoms warrant veterinary evaluation; this does not establish a diagnosis for another dog.",
          },
        ]
      : [
          {
            dog: "Tofu",
            why_relevant:
              "Illustrative shared signal: mealtime behavior around a toddler.",
            lesson:
              "Returned after food guarding around a toddler. Household context matters when evaluating similar mealtime behavior.",
          },
        ]
    : [];
  return {
    summary: memory
      ? medical
        ? "Before a label, ask about pain."
        : "A familiar pattern deserves a different plan."
      : "Mealtime growling raises a behavior concern.",
    risks: memory
      ? medical
        ? ["Possible pain-related behavior", "Cause remains unconfirmed"]
        : ["Toddler in proposed household", "Mealtime guarding observed"]
      : ["Potential food guarding", "Limited individual context"],
    possible_causes:
      memory && medical
        ? [
            "Pain or discomfort may contribute; veterinary assessment is needed.",
            "Behavioral guarding remains a possibility.",
          ]
        : ["Food guarding or stress may contribute; cause is unconfirmed."],
    next_steps: memory
      ? medical
        ? [
            "Request a veterinary assessment before interpreting the behavior.",
            "Keep meal handling calm and arrange human review.",
          ]
        : [
            "Pause the proposed placement for a human-led suitability review.",
            "Discuss a meal-management plan with the shelter team.",
          ]
      : [
          "Document the behavior and arrange a behavior review.",
          "Gather more observations before a placement decision.",
        ],
    recalled_cases: evidence,
  };
}
