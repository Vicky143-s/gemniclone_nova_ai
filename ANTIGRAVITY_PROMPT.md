# Antigravity master build prompt — NOVA AI

Act as a senior full-stack engineer and product designer. Build and verify a complete, production-minded Gemini-inspired AI search assistant named **NOVA AI** in this repository. Do not merely create mockups: every visible control must work, all network calls must be real, and never fabricate search results, citations, login state, or AI responses.

## Required stack
- Frontend: React, Vite, TypeScript
- Styling: responsive CSS or Tailwind; use Framer Motion only where it adds value
- Backend: Node.js + Express
- AI: official Google Gemini Developer API (use the current supported Google Gen AI SDK or documented REST API; verify model IDs and request shapes against current official docs before implementation)
- Search: Gemini Google Search grounding/tool. Display only grounding sources actually returned by the API.
- Optional persistence: Supabase Auth + Postgres, behind environment variables. Keep local browser history as a working fallback.

## Product requirements
1. Premium, polished AI assistant interface: collapsible left sidebar, new chat, recent chats, centered welcome screen, message composer, send/stop controls, responsive mobile navigation, dark/light theme.
2. Real Gemini conversations with prior-turn context; robust loading, streaming if supported, cancellation, retry, clear error states, and safe server-side API key handling.
3. A clearly visible Web Search toggle. When enabled, invoke Google Search grounding. Show citations/sources from the grounding metadata; do not invent sources. When disabled, do not send the search tool.
4. Image attachment with preview, remove attachment, supported image MIME validation and size limits, then pass image bytes to Gemini using the documented inline image format.
5. Voice dictation using browser speech recognition when available; show a graceful unsupported-browser message otherwise.
6. Markdown rendering, fenced code blocks, copy response, regenerate last answer, and stop generation.
7. Local conversation persistence, rename/delete conversations, export chat, and empty state.
8. Accessibility: keyboard support, focus states, semantic buttons, aria labels, contrast, reduced-motion support.
9. Security: API key only on server; validate request bodies, restrict upload size and MIME types, rate limit API, set secure headers, avoid logging secrets, configure CORS safely.
10. Deployment docs for Vercel frontend and a Node host for backend. Explain environment variables and configure frontend API base URL.

## Quality gates
- Inspect existing files before editing; preserve useful work.
- Implement all required files; no TODO placeholders for core functionality.
- Run install, lint/typecheck where configured, and production build. Fix all errors.
- Test `/api/health`, normal chat, search-enabled chat, invalid input, oversized/invalid image, and missing-key error path.
- Add `.env.example`; never add real credentials.
- Keep README accurate about features that are truly implemented and any provider/plan limitations.
- Finish with a concise report listing changed files, commands run, test results, and exact steps I must perform (API key, billing/quota if needed, deployment).

Use a distinctive professional visual identity: deep charcoal background, restrained violet/blue/emerald accents, soft glow, crisp typography, subtle motion, and excellent spacing. Avoid copying Google's logo or claiming this is an official Google product. Brand it as NOVA AI.
