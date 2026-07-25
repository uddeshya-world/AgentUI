import "dotenv/config";
import express from "express";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";

import availabilityRouter from "./routes/availability.js";
import a2aRouter from "./routes/a2a.js";
import agentCardRouter from "./routes/agentCard.js";
import { requestLogger } from "./middleware/security.js";
import { isGeminiConfigured } from "./services/gemini.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(__dirname, "..", "public");

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(cors());
app.use(express.json({ limit: "1mb" }));
app.use(requestLogger);

app.get("/health", (_req, res) => {
  res.json({
    status: "ok",
    service: "lumina-stay",
    gemini: isGeminiConfigured(),
    time: new Date().toISOString(),
  });
});

app.use(agentCardRouter);
app.use(availabilityRouter);
app.use(a2aRouter);

app.use(express.static(publicDir));

// Express 5: no bare "*" path — fall through to index for GET HTML navigations
app.use((req, res, next) => {
  if (req.method !== "GET" && req.method !== "HEAD") return next();
  if (req.path.startsWith("/a2a") || req.path.startsWith("/availability") || req.path.startsWith("/health")) {
    return next();
  }
  if (req.path.startsWith("/.well-known")) return next();
  if (path.extname(req.path)) return next();
  res.sendFile(path.join(publicDir, "index.html"), (err) => {
    if (err) next(err);
  });
});

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: "internal_error", message: err.message });
});

app.listen(PORT, () => {
  console.log(`\n  Lumina Stay · agent-native hotel demo`);
  console.log(`  → http://localhost:${PORT}`);
  console.log(`  → Agent Card: http://localhost:${PORT}/.well-known/agent-card.json`);
  console.log(`  → Gemini: ${isGeminiConfigured() ? "configured" : "not configured (NL prompts limited)"}\n`);
});
