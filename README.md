# Chef Aria — Voice AI Meal Planner

A voice-powered AI micro-app that generates your personal daily cooking plan through natural conversation.

**Features:**
- 🎙️ Real-time voice conversation (OpenAI Realtime API + WebRTC)
- 🍳 Breakfast / Lunch / Dinner plan with ingredients & prep time
- 🛒 Interactive grocery list with checkboxes
- 🔄 Ingredient substitutions for dietary needs
- 💰 Budget feasibility check
- 📱 Mobile-responsive dark UI

---

## Local Development

### 1. Clone & install

```bash
cd AIpromptwar
pnpm install      # or: npm install
```

### 2. Set environment variables

```bash
cp .env.example .env.local
# Edit .env.local and add your OPENAI_API_KEY
```

> Your API key must have access to the **OpenAI Realtime API** (`gpt-realtime-2` by default).
> To use another realtime model, set `OPENAI_REALTIME_MODEL` on the server.

### 3. Run

```bash
pnpm dev
# Open http://localhost:3000
```

---

## Deploy to Vercel (Get a public link)

### Option A — One-click button

Push this folder to a GitHub repo, then:

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new)

1. Click **Deploy with Vercel**
2. Import your GitHub repo
3. Set **Root Directory** to `AIpromptwar` (if it's a subfolder)
4. Add environment variable: `OPENAI_API_KEY` = your key
5. Deploy → you'll get a `*.vercel.app` URL instantly

### Option B — Vercel CLI

```bash
cd AIpromptwar
npx vercel
# Follow prompts, set OPENAI_API_KEY when asked about env vars
```

---

## Architecture

```
Browser (React + WebRTC)
  │
  ├── GET /api/session  →  Next.js API Route
  │                            │
  │                      OpenAI client_secrets API
  │                      (mints 10-min ephemeral key)
  │
  └── WebRTC Data Channel  →  OpenAI Realtime API
        (gpt-realtime-2 by default)
        
        Tool calls fired client-side:
        ├── generate_meal_plan    → cooking:meal-plan event
        ├── generate_grocery_list → cooking:grocery-list event
        ├── suggest_substitution  → cooking:substitution event
        └── check_budget          → cooking:budget event
```

The `OPENAI_API_KEY` is used **server-side only** in `/api/session`. The browser never sees it — only the short-lived ephemeral key (10 min TTL).

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | Next.js 15 (App Router) |
| Voice | OpenAI Realtime API + WebRTC |
| Agent SDK | @openai/agents 0.11.x |
| Styling | Tailwind CSS v4 |
| Icons | Lucide React |
| Validation | Zod |
| Deploy | Vercel |
