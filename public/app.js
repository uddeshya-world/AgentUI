/**
 * Protocol Lens visualizer — Before REST vs After A2A/A2UI
 */

import { renderA2UI } from "./renderer/a2ui-renderer.js";

const $ = (sel) => document.querySelector(sel);

const els = {
  checkIn: $("#checkIn"),
  checkOut: $("#checkOut"),
  guests: $("#guests"),
  nlPrompt: $("#nlPrompt"),
  runComparison: $("#runComparison"),
  runPrompt: $("#runPrompt"),
  beforeJson: $("#beforeJson"),
  beforeStatus: $("#beforeStatus"),
  afterStatus: $("#afterStatus"),
  afterPane: $("#afterPane"),
  a2uiMount: $("#a2uiMount"),
  a2uiError: $("#a2uiError"),
  timeline: $("#timeline"),
};

/** @type {{ checkIn: string, checkOut: string, guests: number, roomId?: string }} */
let bookingState = {
  checkIn: "",
  checkOut: "",
  guests: 2,
};

function iso(d) {
  return d.toISOString().slice(0, 10);
}

function initDates() {
  const inD = new Date();
  inD.setHours(12, 0, 0, 0);
  inD.setDate(inD.getDate() + 7);
  const outD = new Date(inD);
  outD.setDate(outD.getDate() + 2);
  els.checkIn.value = iso(inD);
  els.checkOut.value = iso(outD);
  bookingState.checkIn = els.checkIn.value;
  bookingState.checkOut = els.checkOut.value;
}

function readControls() {
  bookingState.checkIn = els.checkIn.value;
  bookingState.checkOut = els.checkOut.value;
  bookingState.guests = Number(els.guests.value) || 2;
}

function setTimeline(activeStep) {
  const order = ["discover", "invoke", "render", "interact"];
  const idx = order.indexOf(activeStep);
  els.timeline.querySelectorAll(".step").forEach((el) => {
    const step = el.dataset.step;
    const si = order.indexOf(step);
    el.classList.remove("active", "done");
    if (si < idx) el.classList.add("done");
    if (si === idx) el.classList.add("active");
    if (activeStep === "interact" && si <= idx) el.classList.add("done");
  });
}

function syntaxHighlight(json) {
  const escaped = json
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  return escaped.replace(
    /("(\\u[a-zA-Z0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+\-]?\d+)?)/g,
    (match) => {
      let cls = "num";
      if (/^"/.test(match)) {
        cls = /:$/.test(match) ? "key" : "str";
      }
      return `<span class="${cls}">${match}</span>`;
    }
  );
}

async function fetchBefore() {
  readControls();
  els.beforeStatus.textContent = "fetching…";
  const url = `/availability?checkIn=${encodeURIComponent(bookingState.checkIn)}&checkOut=${encodeURIComponent(bookingState.checkOut)}`;
  const res = await fetch(url);
  const data = await res.json();
  if (!res.ok) {
    els.beforeStatus.textContent = "error";
    els.beforeJson.textContent = JSON.stringify(data, null, 2);
    return;
  }
  const pretty = JSON.stringify(data, null, 2);
  els.beforeJson.innerHTML = syntaxHighlight(pretty);
  els.beforeStatus.textContent = `${pretty.split("\n").length} lines · ${data.rooms?.length || 0} rooms`;
}

async function fetchAgentCard() {
  setTimeline("discover");
  els.afterStatus.textContent = "discovering…";
  const res = await fetch("/.well-known/agent-card.json");
  if (!res.ok) throw new Error("Agent Card fetch failed");
  return res.json();
}

async function callA2A(payload) {
  setTimeline("invoke");
  els.afterStatus.textContent = "invoking BookRoom…";
  const body = {
    jsonrpc: "2.0",
    id: String(Date.now()),
    method: "message/send",
    params: {
      message: {
        role: "user",
        parts: [
          {
            kind: "data",
            data: {
              skill: "book-room",
              ...payload,
            },
          },
        ],
      },
    },
  };

  const res = await fetch("/a2a", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  if (json.error) {
    throw new Error(json.error.message || "A2A error");
  }
  return json.result;
}

function showError(msg) {
  els.a2uiError.hidden = !msg;
  els.a2uiError.textContent = msg || "";
}

function extractA2UI(result) {
  const parts = result?.parts || [];
  const dataPart = parts.find((p) => p.kind === "data" && p.data?.a2ui);
  return {
    text: parts.find((p) => p.kind === "text")?.text || "",
    a2ui: dataPart?.data?.a2ui || [],
    meta: dataPart?.data?.meta || result?.metadata || {},
  };
}

function paintA2UI(messages) {
  setTimeline("render");
  els.afterPane.classList.add("is-live");
  els.a2uiMount.replaceChildren();
  renderA2UI(els.a2uiMount, messages, {
    onAction: (name, context, dataModel) => {
      handleA2UIAction(name, context, dataModel);
    },
  });
  setTimeline("interact");
  els.afterStatus.textContent = "live surface";
}

async function handleA2UIAction(name, context, dataModel) {
  const booking = dataModel?.booking || {};
  if (booking.checkIn) {
    bookingState.checkIn = booking.checkIn;
    els.checkIn.value = booking.checkIn;
  }
  if (booking.checkOut) {
    bookingState.checkOut = booking.checkOut;
    els.checkOut.value = booking.checkOut;
  }
  if (booking.guests) {
    bookingState.guests = booking.guests;
    els.guests.value = booking.guests;
  }

  showError("");
  try {
    const result = await callA2A({
      checkIn: bookingState.checkIn,
      checkOut: bookingState.checkOut,
      guests: bookingState.guests,
      roomId: context.roomId || booking.selectedRoomId || null,
      userAction: name,
      context,
    });
    const { a2ui, text } = extractA2UI(result);
    if (!a2ui?.length) {
      showError(text || "No A2UI in response");
      return;
    }
    paintA2UI(a2ui);
  } catch (err) {
    showError(err.message);
    els.afterStatus.textContent = "error";
  }
}

async function runAfter({ prompt } = {}) {
  showError("");
  readControls();
  try {
    await fetchAgentCard();
    const result = await callA2A({
      checkIn: bookingState.checkIn,
      checkOut: bookingState.checkOut,
      guests: bookingState.guests,
      prompt: prompt || undefined,
      userAction: prompt ? undefined : "search_rooms",
    });
    const { a2ui, text, meta } = extractA2UI(result);
    if (!a2ui?.length) {
      showError(text || "Empty A2UI payload");
      els.afterStatus.textContent = "empty";
      return;
    }
    // Sync dates if Gemini filled them
    const dm = a2ui.find((m) => m.updateDataModel)?.updateDataModel?.value;
    if (dm?.checkIn) {
      bookingState.checkIn = dm.checkIn;
      els.checkIn.value = dm.checkIn;
    }
    if (dm?.checkOut) {
      bookingState.checkOut = dm.checkOut;
      els.checkOut.value = dm.checkOut;
    }
    paintA2UI(a2ui);
    if (meta?.gemini?.used && !meta?.gemini?.configured) {
      showError("Gemini not configured on server — structured dates still work.");
    }
  } catch (err) {
    showError(err.message);
    els.afterStatus.textContent = "error";
    console.error(err);
  }
}

async function runComparison() {
  els.runComparison.disabled = true;
  try {
    await Promise.all([fetchBefore(), runAfter()]);
  } finally {
    els.runComparison.disabled = false;
  }
}

async function runPrompt() {
  const prompt = els.nlPrompt.value.trim();
  if (!prompt) {
    showError("Enter a natural language request or pick a chip.");
    return;
  }
  els.runPrompt.disabled = true;
  try {
    await Promise.all([fetchBefore(), runAfter({ prompt })]);
  } finally {
    els.runPrompt.disabled = false;
  }
}

// Events
els.runComparison.addEventListener("click", runComparison);
els.runPrompt.addEventListener("click", runPrompt);
els.nlPrompt.addEventListener("keydown", (e) => {
  if (e.key === "Enter") runPrompt();
});

document.querySelectorAll(".chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    els.nlPrompt.value = chip.dataset.prompt || "";
    runPrompt();
  });
});

initDates();

// Auto-run once so the page is immediately alive
runComparison().catch(console.error);
