/**
 * Browser BookRoom skill — same flow as server, without Gemini.
 * NL prompts use lightweight keyword heuristics for the static demo.
 */

import { filterRooms, getAvailability, validateDateRange } from "./rooms.js";
import {
  generateConfirmationSurface,
  generateResultsSurface,
  generateSearchSurface,
} from "./generators.js";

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

function isoDate(d) {
  return d.toISOString().slice(0, 10);
}

/** Lightweight NL → booking intent for static GitHub Pages demo (no Gemini). */
function parsePromptLocally(prompt) {
  const text = String(prompt || "").toLowerCase();
  const today = new Date();
  today.setHours(12, 0, 0, 0);

  let checkIn = null;
  let checkOut = null;
  let guests = null;
  let roomPreference = "";

  if (text.includes("weekend")) {
    const d = new Date(today);
    const day = d.getDay();
    const daysUntilFri = (5 - day + 7) % 7 || 7;
    d.setDate(d.getDate() + daysUntilFri);
    checkIn = isoDate(d);
    const out = new Date(d);
    out.setDate(out.getDate() + 2);
    checkOut = isoDate(out);
  } else if (text.includes("next week") || text.includes("next friday")) {
    const d = new Date(today);
    const day = d.getDay();
    const target = text.includes("friday") ? 5 : 1;
    let add = (target - day + 7) % 7;
    if (add === 0) add = 7;
    if (!text.includes("friday")) add += 7; // following week Monday
    d.setDate(d.getDate() + add);
    checkIn = isoDate(d);
    const out = new Date(d);
    out.setDate(out.getDate() + 2);
    checkOut = isoDate(out);
  } else if (text.includes("2 nights") || text.includes("two nights")) {
    const d = new Date(today);
    d.setDate(d.getDate() + 7);
    checkIn = isoDate(d);
    const out = new Date(d);
    out.setDate(out.getDate() + 2);
    checkOut = isoDate(out);
  }

  const guestMatch = text.match(/(\d+)\s*guest/);
  if (guestMatch) guests = Number(guestMatch[1]);
  else if (text.includes("for 2") || text.includes("couple")) guests = 2;

  if (text.includes("ocean")) roomPreference = "ocean";
  else if (text.includes("suite")) roomPreference = "suite";
  else if (text.includes("deluxe")) roomPreference = "deluxe";
  else if (text.includes("standard") || text.includes("harbor")) roomPreference = "standard";
  else if (text.includes("luxury") || text.includes("premium")) roomPreference = "luxury";
  else if (text.includes("cheap") || text.includes("budget")) roomPreference = "budget";

  const summary = "Parsed on-device (GitHub Pages static demo — no Gemini server).";
  return { checkIn, checkOut, guests, roomPreference, summary };
}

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
  const geminiMeta = { used: false, configured: false, staticDemo: true };

  if (prompt && String(prompt).trim()) {
    const intent = parsePromptLocally(prompt);
    geminiMeta.used = true;
    checkIn = intent.checkIn || checkIn;
    checkOut = intent.checkOut || checkOut;
    guests = intent.guests ?? guests;
    roomPreference = intent.roomPreference || roomPreference;
    nlSummary = intent.summary || "";
    if (!userAction) userAction = "search_rooms";
  }

  if (userAction === "confirm_booking" && roomId && checkIn && checkOut) {
    const avail = getAvailability(checkIn, checkOut);
    if (avail.error) return errorResult(avail.message);
    const room = avail.rooms.find((r) => r.roomId === roomId);
    if (!room) return errorResult("Room not found for confirmation.");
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

  if (userAction === "select_room" && roomId && checkIn && checkOut) {
    const avail = getAvailability(checkIn, checkOut);
    if (avail.error) return errorResult(avail.message);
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
    if (filtered.error) return errorResult(filtered.message);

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
