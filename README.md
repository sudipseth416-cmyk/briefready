# BriefReady

BriefReady turns unclear project requests into reviewable, approval-ready briefs.

## Run locally

1. Create a Supabase project and run `supabase/migrations/202612120001_initial_schema.sql` in the Supabase SQL Editor.
2. Add the Supabase Project URL and publishable key to `.env` as `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.
3. Install dependencies and start the frontend and analysis API:

   ```bash
   npm install
   npm run dev:full
   ```

4. Open `http://localhost:5173` and create an account. Confirm the email before signing in.

The React app uses Supabase Auth and PostgreSQL. Row Level Security scopes projects, requirements, and approvals to the signed-in owner. The Express API verifies Supabase access tokens before analysis requests. Keep API secret keys and AI provider keys on the server; never expose them through `VITE_` variables.

The **Explore demo workspace** uses sample data in browser memory and does not read or write Supabase account records.

The Express API listens on port 4000. Set `GEMINI_API_KEY` (or `OPENAI_API_KEY`) in `.env` for live structured analysis. If no AI key is set, the API uses the structured fallback.

## Existing local data

The previous development version stored accounts and projects in SQLite. This version no longer reads that local database. Existing records are not migrated automatically; export and import them separately if you need to preserve them.

## Production follow-up

Before launch, configure custom SMTP and production redirect URLs, set `CLIENT_ORIGIN` to the deployed app, use a production hosting provider for the API, and review backups, monitoring, rate limits, and account recovery flows.
