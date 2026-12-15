import { API_URL } from "./api";

export const MAX_RECORDING_BYTES = 10 * 1024 * 1024;
export const MAX_RECORDING_SECONDS = 60;

async function checked(response) {
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(
      typeof data?.detail === "string"
        ? data.detail
        : `Voice service returned HTTP ${response.status}. Manual text remains available.`,
    );
  }
  return response;
}

export async function transcribeAudio(blob, signal) {
  if (!blob.size)
    throw new Error("Recording is empty. Please retry or type the correction.");
  if (blob.size > MAX_RECORDING_BYTES)
    throw new Error(
      "Recording is too large. Please record a shorter correction.",
    );
  const response = await checked(
    await fetch(`${API_URL}/transcribe`, {
      method: "POST",
      headers: { "Content-Type": blob.type || "application/octet-stream" },
      body: blob,
      signal: AbortSignal.any([signal, AbortSignal.timeout(120000)]),
    }),
  );
  const data = await response.json();
  if (typeof data.transcript !== "string" || !data.transcript.trim())
    throw new Error(
      "No speech was recognized. You can still type the correction.",
    );
  return data.transcript.trim();
}

export async function synthesizeNarration(text, signal) {
  const response = await checked(
    await fetch(`${API_URL}/narrate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
      signal: AbortSignal.any([signal, AbortSignal.timeout(120000)]),
    }),
  );
  if (!response.headers.get("Content-Type")?.startsWith("audio/"))
    throw new Error(
      "Voice service returned no playable audio. Text remains available.",
    );
  const blob = await response.blob();
  if (!blob.size)
    throw new Error("Narration audio is empty. Text remains available.");
  return blob;
}
