# Lumina Stay — Agent-Native Hotel Demo (Design Spec)

**Status:** Approved  
**Date:** 2026-07-25  
**Approach:** Option A — Marketing-first demo with schema-faithful A2A/A2UI payloads and a custom lightweight renderer  
**Target ship window:** 4–6 days  

---

## 1. Problem & goals

### Problem

Most businesses expose only REST APIs. Autonomous agents can call those APIs, but discovery is high-friction and the human experience collapses into text-only back-and-forth. Future booking volume will increasingly be initiated by agents, not by humans browsing a website.

### Solution

**Lumina Stay** is a boutique hotel demo that publishes:

1. A valid **A2A Agent Card** for discovery  
2. A traditional **REST availability** endpoint for the “Before” experience  
3. An **A2A skill endpoint** that returns **A2UI-shaped** declarative UI payloads for the “After” experience  
4. A public **landing page + dual-pane visualizer** that makes the difference obvious in ~20 seconds  

### Primary audience

CTO, VP of Product, or Founder evaluating **AgentReady** services — not A2UI protocol contributors.

### Success criteria (V1 done)

- Public URL is live and shareable  
- Valid Agent Card at `/.well-known/agent-card.json`  
- `GET /availability` returns dense, realistic mock JSON  
- `BookRoom` returns inspectable A2UI v0.9-shaped messages  
- Custom renderer shows date selection, room cards, and confirmation  
- Side-by-side visualizer makes Before/After obvious  
- Landing page explains business ROI and includes “Book an Agent-Ready Audit” CTA  
- README documents protocol fidelity assumptions and the custom-renderer choice  

---

## 2. Product scope

### In scope (single complete flow)

```
Discover Agent Card → BookRoom → A2UI room selection → confirmation
```

| Surface | Purpose |
|---------|---------|
| Landing + visualizer | Marketing narrative + live Before/After |
| Agent Card | A2A discovery |
| `GET /availability` | Traditional REST “Before” |
| `POST /a2a` | Skill invocation returning A2UI payloads |
| Mock inventory | In-memory rooms + ~60 days availability |
| Lightweight A2UI renderer | Maps valid A2UI JSON → branded DOM |

### Out of scope (V1)

- Real payments, PMS, or reservations backend  
- OAuth / production auth providers (demo uses Google API key for Gemini only)  
- Multi-hotel or multi-property  
- Free-form LLM-authored arbitrary UI (A2UI surfaces stay template-generated for reliability)  
- Streaming A2A  
- Official Google Lit/Flutter A2UI SDK integration  
- Full A2UI catalog beyond the booking flow subset  
- Production-grade rate limiting, multi-tenant security  

---

## 3. Architecture

Single deployable Node.js (v20+) Express app: static marketing UI and protocol server share one origin so Agent Card URLs, REST, and A2A never drift.

```
┌─────────────────────────────────────────────────────────────┐
│  Lumina Stay (public host: Vercel / Railway / Fly.io)       │
├──────────────────────────────┬──────────────────────────────┤
│  STATIC / LANDING            │  PROTOCOL SERVER             │
│  public/                     │  src/                        │
│  - Marketing narrative       │  - GET /.well-known/         │
│  - Before/After visualizer   │      agent-card.json         │
│  - Lightweight A2UI renderer │  - POST /a2a  (JSON-RPC)     │
│    (vanilla JS)              │  - GET /availability (REST)  │
│                              │  - mock rooms + A2UI gens    │
└──────────────────────────────┴──────────────────────────────┘
```

### Project structure

```
lumina-stay/
├── package.json
├── .env.example                  # GOOGLE_API_KEY= (no real secrets)
├── src/
│   ├── server.js                 # Express app entry
│   ├── data/
│   │   └── rooms.js              # Mock inventory
│   ├── services/
│   │   └── gemini.js             # Google Gemini client (NL → params)
│   ├── routes/
│   │   ├── availability.js       # Traditional REST
│   │   └── a2a.js                # A2A JSON-RPC handling
│   ├── capabilities/
│   │   └── bookRoom.js           # BookRoom skill logic
│   ├── a2ui/
│   │   └── generators.js         # A2UI message builders
│   └── middleware/
│       └── security.js           # Optional request guards
├── public/
│   ├── index.html                # Landing + visualizer
│   ├── styles.css
│   ├── app.js                    # Visualizer orchestration
│   └── renderer/
│       └── a2ui-renderer.js      # Catalog → DOM
├── docs/superpowers/specs/
│   └── 2026-07-25-lumina-stay-design.md
└── README.md
```

### Stack decisions

| Layer | Choice | Rationale |
|-------|--------|-----------|
| Runtime | Node.js 20+ | Plan default; widely deployable |
| Server | Express | Minimal, clear routes |
| Frontend | Static HTML/CSS/vanilla JS | Zero build step; fastest marketing path |
| Data | In-memory mock | No DB operational cost |
| A2UI client | Custom renderer | Avoid Lit/Flutter SDK overhead; keep branded UI control |
| Hosting | Vercel, Railway, or Fly.io | Public URL required |

---

## 4. Protocol design

### 4.1 Agent Card

**Endpoint:** `GET /.well-known/agent-card.json`  
**Fidelity:** A2A Agent Card v1.0 field set (name, description, version, provider, url/interfaces, capabilities, defaultInputModes, defaultOutputModes, skills, optional securitySchemes).

**Identity**

| Field | Value |
|-------|--------|
| `name` | Lumina Stay Booking Agent |
| `description` | Boutique hotel booking agent. Discovers availability and returns agent-native A2UI surfaces for room selection and booking confirmation. |
| `version` | `1.0.0` |
| `provider.organization` | Lumina Stay |
| `provider.url` | Public base URL (or AgentReady marketing URL) |

**Interfaces**

- Primary service URL points at `POST /a2a` on the same public origin.  
- Protocol binding documented as HTTP+JSON / JSON-RPC style messaging consistent with A2A demos.

**Modes**

- `defaultInputModes`: `text/plain`, `application/json`  
- `defaultOutputModes`: `text/plain`, `application/json`, `application/a2ui+json`  

**Capabilities (V1)**

- `streaming`: `false`  
- `pushNotifications`: `false`  

**Skills**

1. **`book-room`** (primary)  
   - Name: Book Room  
   - Description: Search availability for check-in/check-out and return interactive A2UI for room selection and booking confirmation.  
   - Tags: `booking`, `hotel`, `a2ui`  
   - Examples: “Book a room for 2 nights starting Friday”, “Show ocean view rooms next weekend”  
   - Inputs (documented): `checkIn` (YYYY-MM-DD), `checkOut` (YYYY-MM-DD), optional `guests`, optional `roomPreference`  
   - Outputs: A2UI surface messages  

2. **`check-availability`** (thin support)  
   - Same inventory query path; may return A2UI list or JSON depending on request.  
   - Present on the card for discovery completeness; visualizer drives `book-room`.

**Security (demo-grade)**

- Agent Card is public (discovery must not require auth).  
- Optional `apiKey` security scheme may be documented on the Agent Card for demo completeness.  
- **Google API key** (`GOOGLE_API_KEY`) is used server-side for **Gemini** (natural-language intent), never exposed to the browser.  
- Public demo endpoints (`/availability`, Agent Card, structured `POST /a2a` with explicit dates) remain callable without a client-supplied key.

### 4.2 Traditional REST (“Before”)

**Endpoint:** `GET /availability?checkIn=YYYY-MM-DD&checkOut=YYYY-MM-DD`

**Behavior**

- Validate dates (checkOut > checkIn; range within mock horizon ~60 days).  
- Return dense JSON: multiple room types, nightly rates, currency, taxes, fees, amenities arrays, occupancy, cancellation policy snippets, availability flags, room ids.  
- Target ~50–80 lines when pretty-printed — intentionally agent-hostile (parsing burden, no UI affordances).

**Errors**

- `400` for missing/invalid dates  
- `200` with empty `rooms: []` if none available (rare with mock data)

### 4.3 A2A endpoint (“After”)

**Endpoint:** `POST /a2a`

**Request shape (JSON-RPC 2.0)**

```json
{
  "jsonrpc": "2.0",
  "id": "1",
  "method": "message/send",
  "params": {
    "message": {
      "role": "user",
      "parts": [
        {
          "kind": "data",
          "data": {
            "skill": "book-room",
            "checkIn": "2026-08-01",
            "checkOut": "2026-08-03",
            "guests": 2,
            "roomPreference": "ocean",
            "roomId": null,
            "userAction": null
          }
        }
      ]
    }
  }
}
```

- `skill`: `book-room` (required)  
- `checkIn` / `checkOut`: `YYYY-MM-DD` (required for search)  
- `guests`, `roomPreference`: optional  
- `roomId`: set when selecting a room  
- `userAction`: one of `search_rooms` | `select_room` | `confirm_booking` | null (initial invoke)

**Implementation note:** This is an A2A-shaped JSON-RPC envelope optimized for the demo visualizer. Full multi-transport A2A (streaming, push, task lifecycle) is out of scope. Document simplifications in README. Correctness of Agent Card + A2UI message bodies is higher priority than complete A2A transport surface.

**Response**

- JSON-RPC-style success envelope  
- Artifacts / parts include:
  - Short text summary (optional; may be Gemini-assisted when a natural-language prompt is provided)  
  - A2UI message sequence (array of messages)

**LLM policy (Google Gemini + deterministic A2UI)**

| Concern | Approach |
|---------|----------|
| A2UI surfaces | Always produced by deterministic generators in `src/a2ui/generators.js` from mock inventory (schema-stable, DevTools-inspectable) |
| Natural language | When the client sends a free-text prompt (visualizer example chips / chat box), server calls **Gemini** with `GOOGLE_API_KEY` to extract structured params (`checkIn`, `checkOut`, `guests`, `roomPreference`) |
| Fallback | If `GOOGLE_API_KEY` is missing or Gemini fails, structured date controls still work; NL path returns a clear error |

This keeps Option A reliability (no free-form hallucinated component trees) while using a real Google API key for the “agent understands me” moment.

### 4.4 A2UI message fidelity (v0.9-shaped)

Server emits messages aligned with A2UI v0.9 samples (Restaurant Finder / a2ui.org quickstart), not a private invented format.

**Message types used**

1. `createSurface` — `surfaceId`, `catalogId` (document demo catalog id)  
2. `updateComponents` — flat component list with ids  
3. `updateDataModel` — path-bound values (`/booking/checkIn`, `/booking/selectedRoomId`, etc.)

**Component catalog subset (renderer must implement)**

| Component | Use in flow |
|-----------|-------------|
| `Text` | Headings, body, price labels |
| `Card` | Room and confirmation containers |
| `Column` / `Row` | Layout |
| `DateTimeInput` | Check-in / check-out (date enabled) |
| `Button` | Search, select room, confirm |
| `Image` | Room hero thumbnails (URLs or CSS placeholders) |

**Surfaces / flow states**

1. **Search / dates** — date inputs + “Find rooms”  
2. **Results** — room cards carousel (horizontal scroll of Cards) with name, price/night, amenities chips-as-Text, Select button  
3. **Confirmation** — summary card with dates, room, total estimate, mock confirmation id  

**User actions (client → server)**

| Action name | Effect |
|-------------|--------|
| `search_rooms` / date submit | Regenerate results surface |
| `select_room` | Confirmation surface for `roomId` |
| `confirm_booking` | Final confirmation with mock booking id `LUM-XXXX` |

### 4.5 Mock inventory

Room types (minimum):

- Standard  
- Deluxe  
- Suite  
- Ocean View  

Each room includes: `id`, `name`, `description`, `basePrice`, `currency` (USD), `maxGuests`, `amenities[]`, `image` (placeholder), nightly availability map or simple available-by-default with sparse “sold out” blocks for realism.

Horizon: next 60 days from server “today”.

---

## 5. Frontend design

### 5.1 Page job

In ~20 seconds, a CTO should feel: *if agents only get my raw API, they (and their users) will hate the experience — if I speak A2A + A2UI, I become the preferred booking path.*

### 5.2 Information architecture

```
[ Nav: Lumina Stay · Agent-Native Demo · CTA ]

[ Hero: thesis + ROI one-liner ]

[ LIVE VISUALIZER — primary focus ]
  ┌────────────────────┬────────────────────┐
  │ BEFORE             │ AFTER              │
  │ Terminal JSON pane │ Agent timeline +   │
  │ from /availability │ A2UI renderer      │
  └────────────────────┴────────────────────┘
  [ Shared: date controls · Run comparison · example prompts ]

[ Why agents skip REST-only businesses ]
[ How discovery works (Agent Card explainer) ]
[ CTA: Book an Agent-Ready Audit ]
[ Footer: protocol notes + README honesty ]
```

### 5.3 Visualizer choreography (After panel)

Not a single dump — stepped sequence:

1. **Discover** — fetch Agent Card; show name + skills compactly  
2. **Invoke** — show `BookRoom` request (parameters)  
3. **Render** — parse A2UI messages; paint surfaces  
4. **Interact** — select room → confirmation surface  

Before panel always shows the same date range as raw `/availability` JSON (pretty-printed, monospace, dim terminal treatment).

### 5.4 Design tokens

| Token | Value | Role |
|-------|--------|------|
| Ink | `#0B1F2A` | Primary text / deep coastal night |
| Fog | `#E8EEF2` | Page background |
| Champagne | `#C4A574` | Luxury accent |
| Signal | `#3DDC97` | Agent-online / success (sparingly) |
| Coral | `#E07A5F` | “Before” friction / warnings |
| Display font | Fraunces | Hospitality character |
| Body font | Source Sans 3 | Product readability |
| Mono font | IBM Plex Mono | JSON / protocol chrome |

**Signature element — Protocol Lens:** dual viewport; left dim terminal; right illuminates (soft champagne→signal edge glow) when A2UI renders successfully. One memorable moment; surrounding UI stays quiet.

**Aesthetic risks refused:** full-page acid cyberpunk; generic SaaS blue gradient; cream + terracotta “AI default” hospitality template.

### 5.5 Copy principles

- Business-first, plain language  
- Hero: *“Stop waiting for people. Start making your business discoverable to agents.”*  
- CTA: *“Book an Agent-Ready Audit”* (mailto or configurable Calendly URL via env/meta)  
- Errors: what failed + how to fix; no vague apologies  

### 5.6 Accessibility & quality floor

- Responsive to mobile (stacked Before/After)  
- Visible keyboard focus  
- `prefers-reduced-motion` respected (skip glow/step animations)  
- Semantic headings and labeled controls  

---

## 6. API summary

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| `GET` | `/` | Public | Landing + visualizer |
| `GET` | `/health` | Public | Health check |
| `GET` | `/.well-known/agent-card.json` | Public | A2A discovery |
| `GET` | `/availability` | Public | Traditional REST |
| `POST` | `/a2a` | Optional API key | Skill + A2UI responses |

CORS: enabled for demo (public read + visualizer calls).

---

## 7. Error handling

| Case | Behavior |
|------|----------|
| Invalid dates on REST | `400` + `{ error, message }` |
| Invalid skill / params on A2A | JSON-RPC error object with clear message |
| No rooms | A2UI surface with empty-state Text + adjust-dates Button |
| Renderer unknown component | Skip with console warn; show fallback Text if critical |
| Network failure in visualizer | Inline error in panel with Retry |

---

## 8. Secrets & Google API key

### 8.1 Environment variables

| Variable | Required | Purpose |
|----------|----------|---------|
| `GOOGLE_API_KEY` | Recommended (required for NL agent prompts) | Gemini API key; server-side only |
| `GEMINI_API_KEY` | Optional alias | If set and `GOOGLE_API_KEY` unset, use this |
| `GEMINI_MODEL` | Optional | Default e.g. `gemini-2.0-flash` |
| `PORT` | Optional | Server port (default `3000`) |
| `PUBLIC_BASE_URL` | Optional | Absolute origin for Agent Card `url` fields when deployed |

**Never** commit keys. Load from `.env` (gitignored) or host secrets.

### 8.2 Obtaining the key with Google Cloud CLI

Target developer machine already has `gcloud` (project example: active GCP project). Documented setup:

```bash
# 1. Auth + project
gcloud auth login
gcloud config set project YOUR_PROJECT_ID

# 2. Enable Generative Language API (Gemini)
gcloud services enable generativelanguage.googleapis.com

# 3. Create an API key (restrict it in Cloud Console to Generative Language API)
gcloud services api-keys create --display-name="Lumina Stay Gemini" --format="json"
```

Copy the returned key into `.env`:

```env
GOOGLE_API_KEY=AIza...
GEMINI_MODEL=gemini-2.0-flash
```

Alternative: create a key in [Google AI Studio](https://aistudio.google.com/apikey) and export the same `GOOGLE_API_KEY`.

**Key restriction (recommended):** In Google Cloud Console → APIs & Services → Credentials, restrict the key to **Generative Language API** and (when possible) HTTP referrers / IP for production hosts. The demo server holds the key; the browser never receives it.

### 8.3 Runtime security

- Gemini calls only from Node server (`src/services/gemini.js` or equivalent)  
- No executable code in A2UI (declarative components only)  
- Sanitize any user-reflected strings in generated surfaces  
- README states this is a demonstration, not a production booking system  
- `.env` and `.env.*` in `.gitignore`

---

## 9. Testing strategy

Manual + lightweight automated checks:

1. Server starts; `GET /health` → 200  
2. Agent Card is valid JSON with required fields and `book-room` skill  
3. `/availability` returns array of rooms for a valid range  
4. `POST /a2a` BookRoom returns `createSurface` + `updateComponents` + `updateDataModel`  
5. Visualizer: Run comparison populates both panes  
6. Select room → confirmation appears  
7. Mobile viewport: stacked layout usable  

Optional: small Node test script asserting Agent Card keys and A2UI message kinds.

---

## 10. Build order

| Phase | Work |
|-------|------|
| 0 | Google API key via `gcloud` (enable API, create key, `.env`) |
| 1 | Scaffold Express, rooms mock, `/availability`, `/health`, CORS |
| 2 | Agent Card route + `POST /a2a` + BookRoom + A2UI generators |
| 2b | Gemini client: NL prompt → structured booking params (`GOOGLE_API_KEY`) |
| 3 | Lightweight A2UI renderer (catalog subset) |
| 4 | Landing page + dual-pane visualizer + choreography (+ example NL prompts) |
| 5 | Polish, reduced-motion, mobile, README (gcloud setup), deploy |
| 6 | Screenshots / 30–60s demo script for LinkedIn/X (content, not code) |

---

## 11. Documentation & honesty

README must state:

- Custom demo renderer maps A2UI v0.9-shaped JSON; not the official Lit/Flutter SDK  
- Payloads are intended to be inspectable and schema-shaped; full multi-transport A2A compliance is not claimed  
- Mock inventory only; no real bookings  
- Deviations from latest A2A/A2UI specs listed explicitly if any  

---

## 12. Explicit non-goals (reminder)

- Protocol-purist full SDK embedding  
- Feature-complete hotel PMS  
- Multi-skill deep catalog beyond discovery + one polished flow  
- Production hardening  

---

## 13. Open implementation details (resolved defaults)

| Topic | Default |
|-------|---------|
| Frontend framework | Vanilla JS (no React required) |
| A2UI version target | v0.9-shaped messages |
| Confirmation | Mock id `LUM-` + short alphanumeric |
| CTA link | `mailto:` placeholder configurable in HTML/env |
| Hosting | Prefer Railway or Fly for long-running Node; Vercel if serverless-adapted |
| LLM provider | Google Gemini via `GOOGLE_API_KEY` (gcloud or AI Studio) |
| NL without key | Structured date UI still works; NL prompts show setup hint |

---

**End of design spec**
