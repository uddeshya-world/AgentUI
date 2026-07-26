# Lumina Stay — Agent-Native Hotel Demo

**Tagline:** Stop waiting for people. Start making your business discoverable to agents.

Public demonstration of an **A2A** Agent Card + **A2UI**-shaped booking surfaces for a boutique hotel, with a live **Before vs After** visualizer.

## Quick start

```bash
# Node 20+
cp .env.example .env   # or use existing .env with GOOGLE_API_KEY
npm install
npm start
```

Open [http://localhost:3000](http://localhost:3000).

### Public static demo (GitHub Pages)

Live demo (no server required — mock inventory + A2UI run in the browser):

**https://uddeshya-world.github.io/AgentUI/**

Natural-language prompts use on-device heuristics on Pages (full Gemini needs `npm start` + `GOOGLE_API_KEY`).

| Endpoint | Purpose |
|----------|---------|
| `GET /` | Landing + Protocol Lens visualizer |
| `GET /health` | Health + Gemini config flag |
| `GET /.well-known/agent-card.json` | A2A Agent Card |
| `GET /availability?checkIn=&checkOut=` | Traditional REST (“Before”) |
| `POST /a2a` | BookRoom skill → A2UI messages (“After”) |

## Google API key (Gemini)

Natural-language prompts in the visualizer call **Google Gemini** on the server.

### Via Google Cloud CLI

```bash
gcloud auth login
gcloud config set project YOUR_PROJECT_ID
gcloud services enable generativelanguage.googleapis.com
gcloud services api-keys create --display-name="Lumina Stay Gemini" --format=json
```

Put the key in `.env`:

```env
GOOGLE_API_KEY=AIza...
GEMINI_MODEL=gemini-flash-latest
```

Restrict the key to **Generative Language API** in Cloud Console.

Alternative: [Google AI Studio](https://aistudio.google.com/apikey).

**Without a key:** date pickers and structured `POST /a2a` still work; NL prompts return a setup message.

## Architecture (Option A)

- **Server:** schema-faithful Agent Card + A2UI v0.9-shaped JSON (`createSurface`, `updateComponents`, `updateDataModel`)
- **Client:** lightweight custom renderer (not the official Lit/Flutter A2UI SDK) for speed and brand control
- **A2UI content:** deterministic generators from mock inventory (stable for DevTools)
- **Gemini:** NL → structured booking params only

## Protocol notes / deviations

- A2A transport is a **JSON-RPC-shaped** `message/send` used by the demo visualizer — not a full multi-transport A2A stack (no streaming, push, or task lifecycle).
- A2UI messages follow **v0.9 shapes** from public samples; the renderer implements a **catalog subset** (Text, Card, Column, Row, DateTimeInput, Button, Image).
- Inventory is **mock**. Confirmations issue `LUM-XXXX` ids only — no payment or PMS.

## Scripts

```bash
npm start    # production-style serve
npm run dev  # node --watch
npm test     # smoke tests
```

## Project layout

See `docs/superpowers/specs/2026-07-25-lumina-stay-design.md` for the full design.

## License

Demo code for AgentReady marketing / educational use.
