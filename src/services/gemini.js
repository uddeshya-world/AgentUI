/**
 * Google Gemini client — natural language → structured booking params.
 * Uses GOOGLE_API_KEY (or GEMINI_API_KEY). Server-side only.
 */

import { GoogleGenerativeAI } from "@google/generative-ai";
import { getHorizon } from "../data/rooms.js";

function getApiKey() {
  return process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY || "";
}

export function isGeminiConfigured() {
  return Boolean(getApiKey());
}

/**
 * @param {string} prompt - free-text user request
 * @param {{ today?: string }} [opts]
 * @returns {Promise<{ checkIn?: string, checkOut?: string, guests?: number, roomPreference?: string, summary?: string, error?: string }>}
 */
export async function parseBookingIntent(prompt, opts = {}) {
  const key = getApiKey();
  if (!key) {
    return {
      error:
        "GOOGLE_API_KEY is not set. Add it to .env (see gcloud setup in README) or use the date pickers.",
    };
  }

  if (!prompt || !String(prompt).trim()) {
    return { error: "Empty prompt." };
  }

  const horizon = getHorizon();
  const today = opts.today || horizon.start;
  const modelName = process.env.GEMINI_MODEL || "gemini-flash-latest";

  const genAI = new GoogleGenerativeAI(key);
  const model = genAI.getGenerativeModel({
    model: modelName,
    generationConfig: {
      temperature: 0.2,
      responseMimeType: "application/json",
    },
  });

  const system = `You extract hotel booking parameters from traveler messages for Lumina Stay boutique hotel.
Today is ${today}. Inventory horizon is ${horizon.start} to ${horizon.end}.
Return ONLY JSON with keys:
- checkIn: YYYY-MM-DD (required if dates can be inferred)
- checkOut: YYYY-MM-DD (required if dates can be inferred)
- guests: number (default 2)
- roomPreference: short string like "ocean", "suite", "deluxe", "standard", or ""
- summary: one friendly sentence restating the intent

Rules:
- If user says "this weekend", use the next Friday–Sunday (or Sat–Sun if already Friday).
- If user says "next week", use Monday–Wednesday of next week.
- checkOut must be after checkIn; stay length 1–14 nights.
- Clamp dates into the inventory horizon when possible.
- If dates cannot be inferred, omit checkIn/checkOut and explain in summary.`;

  try {
    const result = await model.generateContent([
      { text: system },
      { text: `User message: ${prompt}` },
    ]);
    const text = result.response.text();
    const parsed = JSON.parse(text);
    return {
      checkIn: parsed.checkIn || undefined,
      checkOut: parsed.checkOut || undefined,
      guests: parsed.guests != null ? Number(parsed.guests) : 2,
      roomPreference: parsed.roomPreference || "",
      summary: parsed.summary || "",
    };
  } catch (err) {
    console.error("[gemini]", err.message || err);
    return {
      error: `Gemini request failed: ${err.message || "unknown error"}. Use date pickers instead.`,
    };
  }
}
