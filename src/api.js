export const API_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";
export async function request(path, body) {
  const response = await fetch(`${API_URL}${path}`, {
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(path === "/corrections" ? 120000 : 15000),
  });
  if (!response.ok) throw new Error(`API ${response.status}: ${path}`);
  return response.json();
}
export function validateAssessment(value) {
  if (
    !value ||
    typeof value.summary !== "string" ||
    ![
      "risk_flags",
      "recommended_questions",
      "recommended_actions",
      "evidence",
    ].every((key) => Array.isArray(value[key]))
  )
    throw new Error(
      "The API returned an incomplete assessment. No preview data has been substituted.",
    );
  return value;
}
