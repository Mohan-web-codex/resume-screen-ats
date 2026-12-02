# ResumeScreen

**A practical career intelligence workspace for clearer, more defensible resumes.** ResumeScreen turns PDF, DOCX, and image resumes into an ATS review, role-fit analysis, recruiter readability scan, and an editable career profile—without requiring an account.

[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Next.js](https://img.shields.io/badge/Next.js-App_Router-black?logo=next.js)](https://nextjs.org/)
[![Node.js and Express](https://img.shields.io/badge/Node.js-Express-339933?logo=nodedotjs&logoColor=white)](https://expressjs.com/)
[![Supabase](https://img.shields.io/badge/Supabase-Postgres_Storage-3ECF8E?logo=supabase&logoColor=white)](https://supabase.com/)
[![Gemini AI](https://img.shields.io/badge/Gemini-Optional_AI-4285F4?logo=googlegemini&logoColor=white)](https://ai.google.dev/)
[![Verification](https://img.shields.io/badge/Verification-70%2F70_passing-brightgreen)](#verification)

## What it does

- **Multi-format ingestion:** Parse PDF and DOCX resumes and use OCR for PNG, JPG/JPEG, and WEBP files.
- **ATS score and Parser X-Ray:** Inspect extracted text, layout blocks, parser traps, and score breakdowns.
- **Shortlist probability engine:** Compare suitable roles with a selected dream job and see matched or missing skills.
- **Truth-locked bullet rewriter:** Align resume bullets to a job description without inventing metrics; missing impact is called out with editable placeholders.
- **Six-second recruiter scan:** Review top-third anchors, scan patterns, dense text, and quantified impact.
- **Proof-of-skill micro-projects:** Turn skill gaps into scoped 3–7 day projects with milestones and deliverables.
- **Stress-test interviewer:** Practice six targeted questions tied to claims in the resume.
- **Smart Resume Creator:** Build a single-column resume, scan certificates and public personal websites, and export ATS-friendly PDF or DOCX.
- **Private career profile:** Create a profile manually or from files, merge new documents incrementally, complete missing details, and optionally protect browser-held profile data with a SHA-256 PIN lock.
- **No-login workflow:** No user account, OAuth, or third-party profile scraper is required.

Gemini is optional. With no server key, analysis endpoints use deterministic heuristic behavior so the local product remains testable without cloud credentials.

## Screens

`/` entry and upload · `/home` workspace hub · `/profile` career profile · `/workspace/[resumeId]` ATS analysis · `/creator` resume builder · `/workspace/[resumeId]/dream-job` role readiness and projects · `/workspace/[resumeId]/interview` mock interview · `/activity` browser-owned resume history · `/settings` privacy and workspace controls.

## Architecture

```text
resume-screen-ats/
├── frontend/                 # Next.js App Router UI and browser-owned preferences
│   └── src/
│       ├── app/              # Landing, profile, creator, dashboard, workspaces
│       ├── components/       # Shared navigation, cards, drawers, settings
│       └── lib/              # API client and local profile/settings stores
├── backend/                  # Express API, services, extractors, persistence
│   ├── src/
│   │   ├── config/           # Environment, database, and optional LLM clients
│   │   ├── modules/          # Resumes, X-Ray, roles, projects, rewrite, scans, interview
│   │   └── utils/            # PDF/DOCX/OCR extraction and ATS helpers
│   ├── scripts/              # Isolated API verification
│   └── supabase/migrations/  # Postgres schema and Storage bucket setup
├── shared/types/             # Frontend/backend TypeScript contracts
└── docs/                     # API contracts, build order, deployment
```

The backend follows `routes → controller → service` separation. Supabase Postgres and private Storage are used when configured; otherwise a local JSON and binary store under `backend/.local-data/` supports development. The browser only needs the public API origin. See [API contracts](./docs/API_CONTRACTS.md) and [deployment instructions](./docs/DEPLOYMENT.md).

## Quick start

Requires Node.js and npm. Install workspace dependencies once from the repository root:

```sh
npm install
```

Create local environment files from the safe examples. In PowerShell:

```powershell
Copy-Item backend\.env.example backend\.env
Copy-Item frontend\.env.local.example frontend\.env.local
```

In one terminal, start the backend:

```sh
npm run dev --workspace backend
```

In a second terminal, start the frontend:

```sh
npm run dev --workspace frontend -- --port 3001
```

Open `http://localhost:3001`. Leave the optional Supabase and Gemini values blank to run with local storage and heuristic analysis. Set `GEMINI_API_KEY` only in `backend/.env` to enable Gemini; never put server keys in frontend environment variables.

## Environment variables

| Variable | Where | Purpose |
|---|---|---|
| `PORT` | Backend | API listen port (local default `5101`) |
| `FRONTEND_URL` | Backend | Exact browser origin allowed by production CORS |
| `SUPABASE_URL` | Backend only | Supabase project URL; omit for local JSON/binary storage |
| `SUPABASE_SERVICE_ROLE_KEY` | Backend only | Private Supabase service-role credential |
| `SUPABASE_STORAGE_BUCKET` | Backend | Private file bucket (default `resumes`) |
| `GEMINI_API_KEY` | Backend only | Optional Gemini server credential |
| `GEMINI_MODEL` | Backend | Gemini model name |
| `GEMINI_TIMEOUT_MS` | Backend | AI request timeout |
| `NEXT_PUBLIC_API_URL` | Frontend | Public API base URL, e.g. `http://localhost:5101/api` |

Only `NEXT_PUBLIC_API_URL` belongs in the frontend. Never place `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_URL`, or the server `GEMINI_API_KEY` in Vercel environment variables or client code. A user-entered optional Gemini key is kept in tab-scoped `sessionStorage`.

## Verification

Run the complete local verification workflow:

```sh
npm run verify:all
```

It typechecks both workspaces, builds the frontend for production, and runs backend API checks against an isolated local backend. The verifier explicitly clears Supabase and Gemini credentials for its test process, uses local/heuristic mode, and cleans generated records and files afterward.

The current backend verification suite reports **70/70 checks passing**. Run only the backend suite with:

```sh
npm run verify:backend
```

## Deployment

Deploy the backend to Render, apply Supabase migrations, and deploy the frontend to Vercel. Follow the [deployment guide](./docs/DEPLOYMENT.md) for environment variables, CORS, and migration order.

## License

MIT. See [LICENSE](./LICENSE).
