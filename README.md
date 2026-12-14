# NOVA AI — Gemini-Powered Search Assistant

A full-stack AI search and chat assistant built with **React + Vite + TypeScript** on the frontend and **Node.js + Express** using the official **`@google/genai` SDK (Interactions API)** on the backend.

## Implemented Features

- **Real Gemini Interactions API**: Multi-turn context via stateless `steps` history, SSE streaming (`POST /api/chat/stream`), unary endpoint (`POST /api/chat`), abort/stop generation, retry on failed requests, and regenerate last answer.
- **Model Selector**: Switch between supported current models (`gemini-4-hydrogen`, `gemini-4-neon`, `gemini-4-carbon`, `gemini-3.5-flash-lite`) via `GET /api/models` and `GET /api/health`.
- **Google Search Grounding**: Explicit **Web Search** toggle sends `tools: [{ type: 'google_search' }]` only when enabled, displays executed search queries, and renders only verified `http`/`https` `url_citation` sources returned by the API.
- **Multimodal Image Attachments**: File picker, drag-and-drop, and clipboard paste for `PNG`, `JPEG`, `WEBP`, and `GIF` images up to 5 MB, sent to Gemini using inline image content (`mime_type` + base64 `data`).
- **Voice Dictation**: Uses the browser `SpeechRecognition` / `webkitSpeechRecognition` API where supported, and displays a clear unsupported-browser or permission error message otherwise.
- **Markdown & Code Blocks**: Sanitized Markdown rendering (`marked` + `DOMPurify`) with language headers and one-click code copy buttons.
- **Conversation Management**: Local `localStorage` persistence, filter recent chats, inline rename, delete, clear history with confirmation, and Markdown export.
- **Optional Supabase Sync**: Enable Supabase Auth + Postgres sync (`supabase/schema.sql`) via `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`; falls back cleanly to browser `localStorage` when unconfigured.
- **Security & Accessibility**: Server-side-only `GEMINI_API_KEY`, `helmet` headers, origin-restricted CORS, `express-rate-limit`, Zod payload & decoded image size validation, keyboard shortcuts (`Cmd/Ctrl+K` for new chat, `Esc` to stop generation), `:focus-visible` states, and `prefers-reduced-motion` support.

## Requirements

- **Node.js 20+** (tested on Node 22)
- A **Gemini API key** from [Google AI Studio](https://aistudio.google.com/app/apikey)

## Local Development

1. Configure the backend environment file:
   ```bash
   cp server/.env.example server/.env
   ```
   Edit `server/.env` and set `GEMINI_API_KEY`.

2. Install dependencies:
   ```bash
   npm install
   npm install --prefix server
   npm install --prefix client
   ```

3. Run both frontend and backend in development mode:
   ```bash
   npm run dev
   ```
   - Frontend: `http://localhost:5173` (Vite proxies `/api/*` to `http://localhost:8787`)
   - Backend: `http://localhost:8787`

### Windows PowerShell Quick Start

```powershell
Copy-Item server/.env.example server/.env
notepad server/.env
npm install
npm install --prefix server
npm install --prefix client
npm run dev
```

## Verification Commands

- Backend unit tests: `npm test --prefix server`
- Frontend TypeScript check: `npm run typecheck --prefix client`
- Frontend production build: `npm run build`

## Optional Supabase Auth + Postgres Setup

1. Create a Supabase project and run [supabase/schema.sql](supabase/schema.sql) in the SQL Editor.
2. Copy `client/.env.example` to `client/.env` and fill in:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
3. Restart the Vite dev server (or redeploy on Vercel). Signed-in users will sync conversations to `public.nova_conversations` with Row-Level Security.

## Deployment Guide

### 1. Backend (Node Host: Render, Railway, or Fly.io)

- **Root directory**: `nova-ai/server` (or `server` if repo root is `nova-ai`)
- **Build command**: `npm install`
- **Start command**: `npm start`
- **Environment variables**:
  - `GEMINI_API_KEY`: Your Google Gemini API key (keep secret on the server only)
  - `GEMINI_MODEL`: `gemini-4-hydrogen` (or `gemini-3.5-flash-lite`, `gemini-4-neon`, `gemini-4-carbon`)
  - `PORT`: Provided by your host (default `8787`)
  - `CLIENT_ORIGIN`: Your deployed Vercel URL (e.g. `https://nova-ai.vercel.app`, or comma-separated origins)

### 2. Frontend (Vercel)

- **Root directory**: `nova-ai/client` (or `client`)
- **Framework preset**: Vite (`client/vercel.json` is included for SPA routing)
- **Build command**: `npm run build`
- **Output directory**: `dist`
- **Environment variables**:
  - `VITE_API_BASE_URL`: Your deployed backend URL without trailing slash (e.g. `https://nova-ai-api.onrender.com`)
  - `VITE_SUPABASE_URL` *(optional)*
  - `VITE_SUPABASE_ANON_KEY` *(optional)*

## Notes & Provider Limitations

- **Google Search grounding quota**: Availability and rate limits for `google_search` depend on your Gemini API plan, billing tier, region, and model. If your key returns HTTP `429` with Web Search enabled, turn **Web Search** off or review your quota/billing in Google AI Studio.
- **Voice dictation**: Depends on browser Web Speech API support (`SpeechRecognition` / `webkitSpeechRecognition`) and microphone permissions.
- **Image persistence in local mode**: Raw base64 image payloads are kept in active session memory for multi-turn prompts and omitted from `localStorage` persistence to avoid browser storage quota limits.
