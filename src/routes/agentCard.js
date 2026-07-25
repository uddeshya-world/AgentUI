import { Router } from "express";

const router = Router();

export function buildAgentCard(baseUrl) {
  const origin = baseUrl.replace(/\/$/, "");
  return {
    name: "Lumina Stay Booking Agent",
    description:
      "Boutique hotel booking agent for Lumina Stay. Discovers availability and returns agent-native A2UI surfaces for room selection and booking confirmation — instead of forcing agents (and their users) through raw REST JSON.",
    version: "1.0.0",
    protocolVersion: "1.0",
    url: `${origin}/a2a`,
    provider: {
      organization: "Lumina Stay",
      url: origin,
    },
    documentationUrl: `${origin}/`,
    capabilities: {
      streaming: false,
      pushNotifications: false,
      stateTransitionHistory: false,
    },
    defaultInputModes: ["text/plain", "application/json"],
    defaultOutputModes: ["text/plain", "application/json", "application/a2ui+json"],
    skills: [
      {
        id: "book-room",
        name: "Book Room",
        description:
          "Search availability for check-in/check-out dates and return interactive A2UI for room selection and mock booking confirmation. Accepts structured params or natural language (Gemini).",
        tags: ["booking", "hotel", "a2ui", "hospitality"],
        examples: [
          "Book a room for 2 nights starting next Friday",
          "Show ocean view rooms this weekend for 2 guests",
          "I need a suite next week",
        ],
        inputModes: ["text/plain", "application/json"],
        outputModes: ["application/json", "application/a2ui+json", "text/plain"],
      },
      {
        id: "check-availability",
        name: "Check Availability",
        description:
          "Query mock room inventory for a date range. Prefer book-room for full A2UI booking flow.",
        tags: ["availability", "hotel"],
        examples: ["What rooms are free August 1–3?"],
        inputModes: ["application/json"],
        outputModes: ["application/json", "application/a2ui+json"],
      },
    ],
    supportsAuthenticatedExtendedCard: false,
  };
}

router.get("/.well-known/agent-card.json", (req, res) => {
  const proto = req.get("x-forwarded-proto") || req.protocol;
  const host = req.get("x-forwarded-host") || req.get("host");
  const base =
    process.env.PUBLIC_BASE_URL || `${proto}://${host}`;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=60");
  res.json(buildAgentCard(base));
});

export default router;
