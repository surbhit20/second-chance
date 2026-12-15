export const API_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";
export async function request(path, body) {
  const response = await fetch(`${API_URL}${path}`, {
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(
      ["/corrections", "/assess", "/why"].includes(path) ? 120000 : 15000,
    ),
  });
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    const detail =
      typeof error?.detail === "string" ? ` — ${error.detail}` : "";
    throw new Error(`API ${response.status}: ${path}${detail}`);
  }
  return response.json();
}
export function validateAssessment(value) {
  if (
    !value ||
    typeof value.summary !== "string" ||
    !["risks", "possible_causes", "next_steps"].every(
      (key) =>
        Array.isArray(value[key]) &&
        value[key].every((item) => typeof item === "string"),
    ) ||
    !Array.isArray(value.recalled_cases) ||
    !value.recalled_cases.every(
      (item) =>
        item &&
        ["dog", "lesson", "why_relevant"].every(
          (key) => typeof item[key] === "string",
        ) &&
        (item.source_id === undefined || typeof item.source_id === "string"),
    )
  ) {
    throw new Error(
      "The API returned an incomplete assessment. No preview data has been substituted.",
    );
  }
  return value;
}

export function validateWhy(value) {
  if (
    !value ||
    ![
      "question",
      "answer",
      "source_id",
      "checkpoint_id",
      "commit",
      "evidence",
    ].every((key) => typeof value[key] === "string") ||
    !["question", "answer", "source_id", "checkpoint_id", "commit"].every(
      (key) => value[key].trim(),
    )
  ) {
    throw new Error(
      "The API returned incomplete checkpoint evidence. No checkpoint has been substituted.",
    );
  }
  return value;
}
