import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const PORT = 3456;
const BASE = `http://127.0.0.1:${PORT}`;

let child;

function futureDates() {
  const checkIn = new Date();
  checkIn.setHours(12, 0, 0, 0);
  checkIn.setDate(checkIn.getDate() + 10);
  const checkOut = new Date(checkIn);
  checkOut.setDate(checkOut.getDate() + 2);
  const iso = (d) => d.toISOString().slice(0, 10);
  return { checkIn: iso(checkIn), checkOut: iso(checkOut) };
}

before(async () => {
  child = spawn(process.execPath, ["src/server.js"], {
    env: { ...process.env, PORT: String(PORT) },
    cwd: root,
    stdio: ["ignore", "pipe", "pipe"],
  });
  for (let i = 0; i < 50; i++) {
    try {
      const r = await fetch(`${BASE}/health`);
      if (r.ok) return;
    } catch {
      /* retry */
    }
    await sleep(100);
  }
  throw new Error("Server did not start");
});

after(() => {
  if (child) child.kill();
});

describe("Lumina Stay smoke", () => {
  it("health", async () => {
    const res = await fetch(`${BASE}/health`);
    assert.equal(res.status, 200);
    const j = await res.json();
    assert.equal(j.status, "ok");
  });

  it("agent card has book-room skill", async () => {
    const res = await fetch(`${BASE}/.well-known/agent-card.json`);
    assert.equal(res.status, 200);
    const card = await res.json();
    assert.ok(card.name);
    assert.ok(Array.isArray(card.skills));
    assert.ok(card.skills.some((s) => s.id === "book-room"));
  });

  it("availability returns rooms", async () => {
    const { checkIn, checkOut } = futureDates();
    const res = await fetch(
      `${BASE}/availability?checkIn=${checkIn}&checkOut=${checkOut}`
    );
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.ok(Array.isArray(data.rooms));
    assert.ok(data.rooms.length >= 1);
    assert.ok(data.rooms[0].pricing);
  });

  it("a2a book-room returns a2ui messages", async () => {
    const { checkIn, checkOut } = futureDates();
    const res = await fetch(`${BASE}/a2a`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: "1",
        method: "message/send",
        params: {
          message: {
            role: "user",
            parts: [
              {
                kind: "data",
                data: {
                  skill: "book-room",
                  checkIn,
                  checkOut,
                  guests: 2,
                  userAction: "search_rooms",
                },
              },
            ],
          },
        },
      }),
    });
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.ok(json.result);
    const dataPart = json.result.parts.find((p) => p.kind === "data");
    const a2ui = dataPart.data.a2ui;
    assert.ok(Array.isArray(a2ui));
    assert.ok(a2ui.some((m) => m.createSurface || m.updateComponents));
  });
});
