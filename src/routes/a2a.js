import { Router } from "express";
import { handleBookRoom } from "../capabilities/bookRoom.js";

const router = Router();

function extractData(body) {
  // JSON-RPC message/send
  if (body?.params?.message?.parts) {
    const parts = body.params.message.parts;
    const dataPart = parts.find((p) => p.kind === "data" && p.data) || parts.find((p) => p.data);
    if (dataPart?.data) return { ...dataPart.data };
    const textPart = parts.find((p) => p.kind === "text" || p.text);
    if (textPart?.text) return { prompt: textPart.text, skill: "book-room" };
  }
  // Flat demo body
  if (body?.skill || body?.checkIn || body?.prompt || body?.userAction) {
    return { ...body };
  }
  if (body?.params && !body.params.message) {
    return { ...body.params };
  }
  return {};
}

router.post("/a2a", async (req, res) => {
  const id = req.body?.id ?? "1";
  const data = extractData(req.body);
  const skill = data.skill || "book-room";

  if (skill !== "book-room" && skill !== "check-availability") {
    return res.status(200).json({
      jsonrpc: "2.0",
      id,
      error: {
        code: -32601,
        message: `Unknown skill: ${skill}. Supported: book-room, check-availability.`,
      },
    });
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

    res.json({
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
    });
  } catch (err) {
    console.error("[a2a]", err);
    res.status(200).json({
      jsonrpc: "2.0",
      id,
      error: {
        code: -32603,
        message: err.message || "Internal error",
      },
    });
  }
});

export default router;
