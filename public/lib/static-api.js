/**
 * In-browser stand-in for Express routes — used on GitHub Pages.
 */

import { getAvailability } from "./rooms.js";
import { handleBookRoom } from "./bookRoom.js";

function originBase() {
  const base = (typeof window !== "undefined" && window.LUMINA_BASE) || "";
  const origin = typeof location !== "undefined" ? location.origin : "https://example.invalid";
  return `${origin}${base}`.replace(/\/$/, "");
}

export function buildAgentCard(baseUrl = originBase()) {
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
          "Search availability for check-in/check-out dates and return interactive A2UI for room selection and mock booking confirmation. Accepts structured params or natural language (on-device heuristics on static demo).",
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
    _staticDemo: true,
  };
}

export function staticGetAvailability(checkIn, checkOut) {
  const result = getAvailability(checkIn, checkOut);
  if (result.error) {
    return { ok: false, status: 400, body: { error: "invalid_request", message: result.message } };
  }
  return { ok: true, status: 200, body: result };
}

export async function staticPostA2A(body) {
  const id = body?.id ?? "1";
  let data = {};

  if (body?.params?.message?.parts) {
    const parts = body.params.message.parts;
    const dataPart = parts.find((p) => p.kind === "data" && p.data) || parts.find((p) => p.data);
    if (dataPart?.data) data = { ...dataPart.data };
    else {
      const textPart = parts.find((p) => p.kind === "text" || p.text);
      if (textPart?.text) data = { prompt: textPart.text, skill: "book-room" };
    }
  } else if (body?.skill || body?.checkIn || body?.prompt || body?.userAction) {
    data = { ...body };
  } else if (body?.params && !body.params.message) {
    data = { ...body.params };
  }

  const skill = data.skill || "book-room";
  if (skill !== "book-room" && skill !== "check-availability") {
    return {
      jsonrpc: "2.0",
      id,
      error: {
        code: -32601,
        message: `Unknown skill: ${skill}. Supported: book-room, check-availability.`,
      },
    };
  }

  try {
    const result = await handleBookRoom({
      checkIn: data.checkIn,
      checkOut: data.checkOut,
      guests: data.guests,
      roomPreference: data.roomPreference,
      roomId: data.roomId,
      userAction: data.userAction,
      prompt: data.prompt,
      context: data.context || {},
    });

    return {
      jsonrpc: "2.0",
      id,
      result: {
        role: "agent",
        parts: [
          { kind: "text", text: result.text },
          {
            kind: "data",
            mimeType: "application/a2ui+json",
            data: {
              a2ui: result.a2ui,
              meta: result.meta,
            },
          },
        ],
        metadata: {
          skill: "book-room",
          ok: result.ok,
          ...result.meta,
        },
      },
    };
  } catch (err) {
    return {
      jsonrpc: "2.0",
      id,
      error: {
        code: -32603,
        message: err.message || "Internal error",
      },
    };
  }
}
