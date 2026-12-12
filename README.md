<div align="center">
  <img src="public/images/logo.png" alt="BriefReady logo" width="96" />
  <h1>BriefReady</h1>
  <p><strong>Make the work clear.</strong></p>
  <p>Turn early project ideas into structured briefs that clients and freelancers can review, clarify, and approve together.</p>
  <p>
    <a href="https://briefready-wine.vercel.app/"><strong>Open BriefReady</strong></a>
    · <a href="#getting-started">Run locally</a>
    · <a href="#architecture">Architecture</a>
  </p>
</div>

---

## Table of contents

- [About](#about)
- [Product capabilities](#product-capabilities)
- [Project structure](#project-structure)
- [Architecture](#architecture)
- [Technology](#technology)
- [Getting started](#getting-started)
- [Environment variables](#environment-variables)
- [Supabase setup](#supabase-setup)
- [Run the application](#run-the-application)
- [Production deployment](#production-deployment)
- [Data and security](#data-and-security)
- [Troubleshooting](#troubleshooting)

## About

[BriefReady](https://briefready-wine.vercel.app/) helps clients and freelancers agree on project scope before the work begins. It turns a plain-language request into a reviewable brief with requirements grouped as **Confirmed**, **Ambiguous**, **Missing**, and **Suggested**. Participants can refine the brief, ask questions, share drafts, track deliverables, and record approval decisions in one workspace.

Use **Explore demo workspace** from the sign-in screen to inspect the app with sample data. The demo workspace is held in browser memory; it does not create or access an account or persist project changes to Supabase.

## Product capabilities

- **Client Studio:** A guided, multi-step intake for project type, goals, pages, features, visual direction, technology preferences, schedule, budget, and handoff details.
- **Request analysis:** Turn a natural-language request into categorized requirements, clarification questions, and a deliverables checklist. Configure Gemini or OpenAI for provider-backed analysis; without a provider key the API returns a structured fallback.
- **Brief management:** Review and edit requirements, their classification and source context; organize projects and track deliverables.
- **Client and freelancer handoff:** Share a client-created brief with a freelancer by email address, then review shared projects in role-specific views.
- **Messages and decisions:** Keep project conversations in the workspace, share drafts, request client approval, approve a brief, or request changes.
- **Export and communication:** Export a brief to PDF, and use configured email delivery for invitations and client replies. Phone, text, and WhatsApp links are available when contact details are present.
- **Search and help:** Find workspace content and browse the in-app help and FAQ content.

## Project structure

```text
Briefready/
├── public/
│   └── images/
│       ├── logo.png                  # App logo and browser favicon
│       └── ...                       # Client Studio project-type illustrations
├── server/
│   ├── analysis.js                   # AI providers and structured analysis fallback
│   ├── db.js                         # Legacy local SQLite schema; not the active account store
│   ├── index.js                      # Express API, auth verification, email and analysis routes
│   └── package.json                  # Node module type for the API
├── src/
│   ├── components/
│   │   ├── ui/                       # Reusable and animated interface components
│   │   ├── AppSearch.tsx             # Workspace search
│   │   ├── BriefExtras.tsx           # Brief export and supporting controls
│   │   ├── ChatBot.tsx               # In-app assistant interface
│   │   ├── MyRequests.tsx            # Client request workspace
│   │   ├── ProjectsBoard.tsx         # Freelancer project board
│   │   ├── SettingsPage.tsx          # Account settings view
│   │   └── faqs.md                   # In-app frequently asked questions
│   ├── lib/                          # Formatting and utility helpers
│   ├── App.tsx                       # App shell, authentication, views and workflows
│   ├── api.ts                        # Supabase data access and Express API client
│   ├── data.ts                       # Demo data and UI option lists
│   ├── main.tsx                      # React entry point
│   ├── storage.ts                    # Browser/local storage helpers
│   ├── styles.css                    # Base styles
│   ├── supabase.ts                   # Supabase client configuration
│   ├── types.ts                      # Shared application types
│   ├── dark.css                      # Dark theme styles
│   └── redesign.css                  # Current interface styling
├── supabase/
│   └── migrations/                   # Ordered PostgreSQL schema, RLS, sharing and workflow changes
├── .env.example                      # Environment variable template
├── index.html                        # Vite HTML shell and favicon
├── package.json                      # Scripts and app dependencies
├── vercel.json                       # SPA deep-link rewrite for Vercel
├── vite.config.ts                    # Vite, React, Tailwind and @ alias configuration
└── tsconfig*.json                    # TypeScript project configuration
```

## Architecture

```mermaid
flowchart LR
    User[Client or freelancer] --> Web[React + TypeScript SPA\nVite on Vercel]
    Web --> Auth[Supabase Auth]
    Web --> Data[Supabase PostgreSQL\nprojects, requirements, messages]
    Web --> API[Express API\nNode.js on Render]
    API --> Auth
    API --> AI[Gemini or OpenAI\nstructured request analysis]
    API --> Mail[Gmail SMTP\ninvitations and replies]
    Demo[Explore demo workspace] -. sample data in memory .-> Web
```

### Request and data flow

1. Users sign up or sign in with Supabase Auth. Account workspaces load their projects and messages from Supabase.
2. When a signed-in user analyzes a request, the browser sends it to the Express API with a Supabase access token. The API checks the token with Supabase Auth before processing the request.
3. The API uses the configured Gemini or OpenAI provider to generate structured analysis. When neither provider key is configured, it returns its built-in structured fallback.
4. The browser saves projects and requirements to Supabase. PostgreSQL migrations define the tables, functions, indexes, and row-level security policies used by the application.
5. Client and freelancer workflows use project sharing, messages, drafts, deliverable checklists, and approval functions in Supabase. Email notifications are sent by the API when Gmail credentials are configured.
6. Vercel serves the frontend. The rewrite in `vercel.json` routes deep links to the SPA entry point. The API is deployed separately and its public base URL is embedded in the frontend at build time.

The current account data store is **Supabase PostgreSQL**. `server/db.js` describes a legacy SQLite development schema; the app no longer uses it for account or project persistence. Existing records from that earlier version are not migrated automatically.

## Technology

| Area | Technology |
| --- | --- |
| Web application | React 18, TypeScript, Vite |
| UI and motion | Tailwind CSS 4, Radix UI, Lucide, Framer Motion, GSAP |
| Authentication and database | Supabase Auth and PostgreSQL |
| API | Node.js, Express, Zod |
| Request analysis | Gemini or OpenAI, with a structured fallback |
| Email | Nodemailer with Gmail SMTP |
| Brief export | jsPDF |
| Hosting | Vercel for the frontend; separate Node hosting such as Render for the API |

## Getting started

### Prerequisites

- Node.js **22.13 or later**. The legacy SQLite module in `server/db.js` uses the built-in `node:sqlite` module, which is available from Node.js 22.13; the active API does not currently import this legacy database module.
- npm
- A Supabase project for account-backed sign-in and persistence
- Optional: a Gemini or OpenAI API key for provider-backed request analysis
- Optional: a Gmail account and app password for outbound email

### Clone and install

```bash
git clone <repository-url>
cd Briefready
npm install
```

Create a local environment file from the template:

```bash
cp .env.example .env
```

On Windows PowerShell, use `Copy-Item .env.example .env` instead. Edit `.env` with your Supabase URL and publishable key before using account-backed features.

## Environment variables

See [`.env.example`](.env.example) for the full template. Keep `.env` local and never commit it. `VITE_` values are included in the browser build, so only use the Supabase publishable key and other values explicitly intended to be public there. Keep AI and Gmail credentials on the API server.

| Variable | Used by | Required | Purpose |
| --- | --- | --- | --- |
| `VITE_SUPABASE_URL` | Frontend | Yes for accounts | Supabase project URL, such as `https://<project-ref>.supabase.co` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Frontend | Yes for accounts | Supabase publishable browser key; never put a secret or service-role key here |
| `VITE_API_URL` | Frontend | Production | Public API base URL including `/api`, e.g. `https://<service>.onrender.com/api`; leave unset locally to use port 4000 |
| `PORT` | API | No | API listen port; defaults to `4000` |
| `CLIENT_ORIGIN` | API | Production | Comma-separated allowed frontend origins; locally defaults to `http://localhost:5173` |
| `SUPABASE_URL` | API | Yes for authenticated API routes | Supabase project URL used to verify access tokens; falls back to `VITE_SUPABASE_URL` |
| `SUPABASE_PUBLISHABLE_KEY` | API | Yes for authenticated API routes | Public key sent when verifying access tokens; falls back to `VITE_SUPABASE_PUBLISHABLE_KEY` |
| `GEMINI_API_KEY` | API | No | Enables Gemini request analysis |
| `GEMINI_MODEL` | API | No | Gemini model override, if supported by the current analysis implementation |
| `OPENAI_API_KEY` | API | No | Enables OpenAI request analysis |
| `OPENAI_MODEL` | API | No | OpenAI model override, if supported by the current analysis implementation |
| `GMAIL_USER` | API | No | Gmail sender account for invitations and replies |
| `GMAIL_APP_PASSWORD` | API | No | Gmail app password used for SMTP; do not use the account's regular password |

Configure at least one supported AI provider key if you need provider-backed analysis. Email credentials are only necessary for email delivery; in-app sharing and messaging use the database.

## Supabase setup

1. Create a Supabase project.
2. In the Supabase SQL Editor, apply every file under [`supabase/migrations/`](supabase/migrations/) in **filename order**. These migrations define the schema and later project sharing, messaging, drafts, and approval workflows.
3. Copy the project URL and publishable key into `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in `.env`.
4. For the API, set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` to the same values. The API uses these to verify user access tokens.
5. In Supabase Authentication URL Configuration, set the local Site URL to `http://localhost:5173` while developing. Include the local app URL in allowed redirect URLs. For deployment, add the production URL too.
6. Configure email confirmation and password recovery URLs in keeping with your Supabase Auth settings. Configure custom SMTP before relying on those Auth emails in production.

## Run the application

Start the API and frontend together:

```bash
npm run dev:full
```

Or start them in separate terminals:

```bash
npm run server
```

```bash
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). The API listens on [http://localhost:4000](http://localhost:4000); its health endpoint is [http://localhost:4000/api/health](http://localhost:4000/api/health).

To run a production build locally:

```bash
npm run build
npm run preview
```

## Production deployment

The live frontend is [briefready-wine.vercel.app](https://briefready-wine.vercel.app/). The frontend and Express API are separate deployable services; the API service must be configured and reachable for authenticated analysis and email features.

### Frontend on Vercel

1. Import the repository into Vercel with the project root as the root directory.
2. Set the build command to `npm run build` and the output directory to `dist`.
3. Add `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, and `VITE_API_URL` to the Vercel deployment environment. Set `VITE_API_URL` to your API base URL ending in `/api`.
4. Apply the Supabase migrations to the production project and set its Auth Site URL and allowed redirect URLs to the Vercel domain (and any custom domain).
5. Redeploy the frontend after changing `VITE_` values; Vite reads these when building.

`vercel.json` supplies the single-page application rewrite required for direct navigation to frontend routes.

### API on Render or another Node host

1. Create a Node web service from the repository root.
2. Use `npm install` as the build command and `npm run server` as the start command.
3. Configure `PORT` if required by the host, plus `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and `CLIENT_ORIGIN`. Set `CLIENT_ORIGIN` to the exact frontend origin, such as `https://briefready-wine.vercel.app` (no path or trailing slash). Separate multiple origins with commas.
4. Add `GEMINI_API_KEY` or `OPENAI_API_KEY` for live analysis. Add `GMAIL_USER` and `GMAIL_APP_PASSWORD` if outbound email is required.
5. Set the frontend's `VITE_API_URL` to `https://<your-service>.onrender.com/api` and redeploy the frontend.
6. Check `https://<your-service>/api/health` to confirm the API is running.

Do not configure the legacy local SQLite database as production storage. Its data is not shared with the Supabase-backed account workspaces.

## Data and security

- Supabase Auth manages account sessions. Email verification is required by the authenticated API routes.
- The browser uses the Supabase publishable key and the signed-in user's access token. Database row-level security and database functions mediate access to account data and shared project workflows.
- The Express API verifies bearer tokens with Supabase Auth before processing protected analysis, sharing-email, and reply-email requests.
- AI provider keys and Gmail app passwords must only exist in the API environment, not in browser `VITE_` variables or committed files.
- CORS is restricted by `CLIENT_ORIGIN` in production. Set it to your exact deployed frontend origin.
- The demo workspace uses bundled sample content in memory and is separate from authenticated Supabase accounts.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Supabase is not configured | Add the project URL and publishable key to `.env`, then restart Vite. |
| Email confirmation or password reset returns to the wrong place | Check the Supabase Auth Site URL and allowed redirect URLs for the current local or production origin. |
| Analysis says the API is unreachable | Start the Express API locally, or verify that `VITE_API_URL` points to the deployed API and ends in `/api`. |
| Authenticated API calls return 401 or 503 | Check that the browser has a valid verified session and that the API has the matching Supabase URL and publishable key. |
| A deployed browser call is blocked by CORS | Add the exact frontend origin to the API's comma-separated `CLIENT_ORIGIN` value, then restart or redeploy the API. |
| Analysis uses the structured fallback | Configure `GEMINI_API_KEY` or `OPENAI_API_KEY` on the API service and restart it. |
| Project invitation or reply email is unavailable | Configure `GMAIL_USER` and `GMAIL_APP_PASSWORD` on the API service. Database sharing and in-app messages do not depend on Gmail. |
| Direct navigation to a deployed page returns 404 | Ensure the deployed frontend is using this repository's `vercel.json` rewrite configuration. |

---

<div align="center">
  <sub>BriefReady · Make the work clear before the work begins.</sub>
</div>
