export const dogs = [
  {
    id: "tofu",
    name: "Tofu",
    breed: "A little cautious. A lot to give.",
    age: "3 years",
    type: "Mixed breed",
    case: "001",
    history:
      "Returned after food guarding around a toddler. Previous placement notes describe tension when a child approached the food bowl.",
    context:
      "Reassessment after a return. Understand the household context before considering another placement.",
    tag: "A story worth remembering",
  },
  {
    id: "dunkin",
    name: "Dunkin",
    breed: "A fresh start, with familiar signs.",
    age: "2 years",
    type: "Mixed breed",
    case: "002",
    history:
      "Mealtime guarding observed in the shelter. A proposed adopter has a toddler at home.",
    context:
      "Proposed placement includes a toddler. Compare current observations with Tofu’s earlier return.",
    tag: "A familiar pattern",
  },
  {
    id: "leo",
    name: "Leo",
    breed: "Sometimes, behavior is a question.",
    age: "5 years",
    type: "Mixed breed",
    case: "003",
    history:
      "Growling during meals was recorded as possible food guarding. A human later entered a veterinary correction identifying dental pain.",
    context:
      "Veterinary correction changes the interpretation of meal-related growling. Preserve the limits of that correction.",
    tag: "A correction that matters",
  },
  {
    id: "sora",
    name: "Sora",
    breed: "More than a first impression.",
    age: "3 years",
    type: "Golden retriever",
    case: "004",
    history:
      "Growling during meals. Similar symptoms to Leo, whose earlier assessment was corrected after a veterinary finding of dental pain.",
    context:
      "New assessment after a complete agent restart. Can Leo’s correction inform the questions we ask for Sora?",
    tag: "A new face. A remembered lesson.",
  },
];
export function assessment(id, memory) {
  const medical = ["sora", "leo"].includes(id);
  const evidence = memory
    ? medical
      ? [
          {
            source_id: "correction:leo:vet-001",
            dog_id: "leo",
            title: "Leo · Veterinary correction",
            excerpt:
              "Meal-related growling was associated with dental pain. Similar symptoms warrant veterinary evaluation; this does not establish a diagnosis for another dog.",
          },
        ]
      : [
          {
            source_id: "history:tofu:return-001",
            dog_id: "tofu",
            title: "Tofu · Previous placement return",
            excerpt:
              "Returned after food guarding around a toddler. Household context matters when evaluating similar mealtime behavior.",
          },
        ]
    : [];
  return {
    dog_id: id,
    memory_enabled: memory,
    summary: memory
      ? medical
        ? "Before a label, ask about pain."
        : "A familiar pattern deserves a different plan."
      : "Mealtime growling raises a behavior concern.",
    risk_flags: memory
      ? medical
        ? ["Possible pain-related behavior", "Cause remains unconfirmed"]
        : ["Toddler in proposed household", "Mealtime guarding observed"]
      : ["Potential food guarding", "Limited individual context"],
    recommended_questions: memory
      ? medical
        ? [
            "Has a veterinarian assessed oral discomfort?",
            "Does growling happen with chewing or food texture?",
          ]
        : [
            "Can the home reliably separate children during meals?",
            "What support and supervision can the adopter provide?",
          ]
      : [
          "How often does growling occur?",
          "What happens when someone approaches the bowl?",
        ],
    recommended_actions: memory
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
    evidence,
    requires_human_review: true,
    recall_status: memory ? "preview_evidence_only" : "memory_disabled",
    duration_ms: 0,
  };
}
