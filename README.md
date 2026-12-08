# BriefReady

BriefReady turns unclear project requests into reviewable, approval-ready briefs.

## Run locally

```bash
npm install
copy .env.example .env
npm run dev:full
```

The app now includes an Express API backed by Node's built-in SQLite support. It provides registration, login, JWT sessions, protected project CRUD, explicit approvals, and server-side request analysis. The React app has a live account screen, backend project loading/saving, and server-side assisted analysis. Gemini is the preferred AI provider; add `GEMINI_API_KEY` to `.env` for live structured analysis. The default model is `gemini-3.5-flash-lite`; override `GEMINI_MODEL` if your Google project exposes a different current model. If no AI key is configured, analysis uses the validated structured fallback instead of failing.

For frontend-only work, use `npm run dev`. For the API alone, use `npm run server`.

The API creates `server/data/briefready.db` on first start. The database is local and ignored by source control. Node 22.5+ is required for the built-in `node:sqlite` runtime.

## Project records

Implementation decisions and completed work are tracked in `records/implementation-log.md`.

## Production follow-up

Remaining production work includes protected client sharing, password reset/email verification, rate limiting, migration management, and PDF/Markdown/DOCX export.
