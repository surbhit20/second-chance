// Presentation aliases only. Never apply to identifiers or verbatim source evidence.
export function displayAnimalName(text) {
  return text.replace(
    /(?<![\p{L}\p{N}_:/-])Sora(?![\p{L}\p{N}_/-])/gu,
    "Sophie",
  );
}

export function displayAssessmentText(text, sourceIds = []) {
  const ids = [...new Set(sourceIds.filter(Boolean))];
  if (!ids.length) return displayAnimalName(text);
  const escaped = ids.map((id) => id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return text
    .split(new RegExp(`(${escaped.join("|")})`, "g"))
    .map((part) => (ids.includes(part) ? part : displayAnimalName(part)))
    .join("");
}

// Asset lookup follows the display alias without changing backend identifiers.
export function animalPortrait(id) {
  return `/dogs/${id === "sora" ? "sophie" : id}.webp`;
}
