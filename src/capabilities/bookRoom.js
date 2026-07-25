/**
 * BookRoom skill — inventory + A2UI surface generation.
 */

import { filterRooms, getAvailability, validateDateRange } from "../data/rooms.js";
import {
  generateConfirmationSurface,
  generateResultsSurface,
  generateSearchSurface,
} from "../a2ui/generators.js";
import { parseBookingIntent, isGeminiConfigured } from "../services/gemini.js";

function mockBookingId() {
  const part = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `LUM-${part}`;
}

function defaultDates() {
  const checkIn = new Date();
  checkIn.setHours(12, 0, 0, 0);
  checkIn.setDate(checkIn.getDate() + 7);
  const checkOut = new Date(checkIn);
  checkOut.setDate(checkOut.getDate() + 2);
  const iso = (d) => d.toISOString().slice(0, 10);
  return { checkIn: iso(checkIn), checkOut: iso(checkOut) };
}

/**
 * @param {object} input
 * @param {string} [input.checkIn]
 * @param {string} [input.checkOut]
 * @param {number} [input.guests]
 * @param {string} [input.roomPreference]
 * @param {string} [input.roomId]
 * @param {string|null} [input.userAction]
 * @param {string} [input.prompt] - natural language
 * @param {object} [input.context] - event context from A2UI
 */
export async function handleBookRoom(input = {}) {
  let {
    checkIn,
    checkOut,
    guests = 2,
    roomPreference = "",
    roomId = null,
    userAction = null,
    prompt = "",
    context = {},
  } = input;

  roomId = roomId || context.roomId || null;
  let nlSummary = "";
  let geminiMeta = { used: false, configured: isGeminiConfigured() };

  // Natural language path
  if (prompt && String(prompt).trim()) {
    const intent = await parseBookingIntent(prompt);
    geminiMeta.used = true;
    if (intent.error) {
      const defaults = defaultDates();
      return {
        ok: true,
        text: intent.error,
        a2ui: generateSearchSurface({
          checkIn: checkIn || defaults.checkIn,
          checkOut: checkOut || defaults.checkOut,
          guests,
          message: intent.error,
        }),
        meta: { gemini: geminiMeta, stage: "search" },
      };
    }
    checkIn = intent.checkIn || checkIn;
    checkOut = intent.checkOut || checkOut;
    guests = intent.guests ?? guests;
    roomPreference = intent.roomPreference || roomPreference;
    nlSummary = intent.summary || "";
    if (!userAction) userAction = "search_rooms";
  }

  // Confirm booking
  if (userAction === "confirm_booking" && roomId && checkIn && checkOut) {
    const avail = getAvailability(checkIn, checkOut);
    if (avail.error) {
      return errorResult(avail.message);
    }
    const room = avail.rooms.find((r) => r.roomId === roomId);
    if (!room) {
      return errorResult("Room not found for confirmation.");
    }
    const bookingId = mockBookingId();
    return {
      ok: true,
      text: `Mock booking ${bookingId} confirmed for ${room.name}.`,
      a2ui: generateConfirmationSurface({
        checkIn,
        checkOut,
        guests,
        room,
        bookingId,
        confirmed: true,
      }),
      meta: { gemini: geminiMeta, stage: "confirmed", bookingId },
    };
  }

  // Select room → confirmation preview
  if (userAction === "select_room" && roomId && checkIn && checkOut) {
    const avail = getAvailability(checkIn, checkOut);
    if (avail.error) {
      return errorResult(avail.message);
    }
    const room = avail.rooms.find((r) => r.roomId === roomId);
    if (!room || room.availability.status !== "AVAILABLE") {
      return errorResult("That room is not available for the selected dates.");
    }
    return {
      ok: true,
      text: `Selected ${room.name}. Confirm to hold (demo).`,
      a2ui: generateConfirmationSurface({
        checkIn,
        checkOut,
        guests,
        room,
        confirmed: false,
      }),
      meta: { gemini: geminiMeta, stage: "confirm" },
    };
  }

  // Search / initial with dates
  if (userAction === "search_rooms" || (checkIn && checkOut && userAction !== "reset_search")) {
    if (context.reset) {
      const d = defaultDates();
      return {
        ok: true,
        text: "Choose your dates to begin.",
        a2ui: generateSearchSurface({ ...d, guests }),
        meta: { gemini: geminiMeta, stage: "search" },
      };
    }

    if (!checkIn || !checkOut) {
      const d = defaultDates();
      return {
        ok: true,
        text: nlSummary || "Provide check-in and check-out dates.",
        a2ui: generateSearchSurface({
          checkIn: checkIn || d.checkIn,
          checkOut: checkOut || d.checkOut,
          guests,
          message: nlSummary || "Select dates to see agent-native room cards.",
        }),
        meta: { gemini: geminiMeta, stage: "search" },
      };
    }

    const validation = validateDateRange(checkIn, checkOut);
    if (!validation.ok) {
      return errorResult(validation.message, { checkIn, checkOut, guests });
    }

    const filtered = filterRooms(checkIn, checkOut, { guests, roomPreference });
    if (filtered.error) {
      return errorResult(filtered.message);
    }

    const summary =
      nlSummary ||
      (roomPreference
        ? `Showing rooms matching “${roomPreference}”.`
        : `${filtered.rooms.length} rooms ready for agent-native selection.`);

    return {
      ok: true,
      text: summary,
      a2ui: generateResultsSurface({
        checkIn,
        checkOut,
        guests,
        rooms: filtered.rooms,
        summary,
      }),
      meta: {
        gemini: geminiMeta,
        stage: "results",
        roomCount: filtered.rooms.length,
      },
    };
  }

  // Default: search form
  const d = defaultDates();
  return {
    ok: true,
    text: "Lumina Stay is ready. Choose dates or send a natural language request.",
    a2ui: generateSearchSurface({
      checkIn: checkIn || d.checkIn,
      checkOut: checkOut || d.checkOut,
      guests: guests || 2,
    }),
    meta: { gemini: geminiMeta, stage: "search" },
  };
}

function errorResult(message, dates = {}) {
  const d = defaultDates();
  return {
    ok: false,
    text: message,
    a2ui: generateSearchSurface({
      checkIn: dates.checkIn || d.checkIn,
      checkOut: dates.checkOut || d.checkOut,
      guests: dates.guests || 2,
      message,
    }),
    meta: { stage: "error" },
  };
}
