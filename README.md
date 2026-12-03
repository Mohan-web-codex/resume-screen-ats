# ResumeScreen

**A practical career workspace for turning a resume into clearer, defensible evidence.** Upload a PDF, DOCX, or image and get ATS analysis, role fit, recruiter readability, and an editable career profile—without an account.

[![Next.js](https://img.shields.io/badge/Next.js-App_Router-black?logo=next.js)](https://nextjs.org/) [![Express](https://img.shields.io/badge/Express-5-339933?logo=express&logoColor=white)](https://expressjs.com/) [![Supabase](https://img.shields.io/badge/Supabase-Postgres_Storage-3ECF8E?logo=supabase&logoColor=white)](https://supabase.com/) [![Render](https://img.shields.io/badge/API-Render-46E3B7)](https://render.com/) [![Vercel](https://img.shields.io/badge/UI-Vercel-black?logo=vercel)](https://vercel.com/)

Live demo: [coming soon](#deployment)

## Product tour

| Entry and upload | Profile workspace |
|---|---|
| ![Resume upload](docs/screenshots/01-landing.png) | ![Career profile](docs/screenshots/02-profile-wizard.png) |
| ATS analysis | Resume creator |
| ![ATS analyzer](docs/screenshots/04-ats-analyzer.png) | ![Resume creator](docs/screenshots/05-resume-creator.png) |

## Core workflows

| Workflow | What it does |
|---|---|
| Multi-format ingestion | Extract PDF and DOCX text; OCR PNG, JPEG, and WEBP resumes. |
| ATS + Parser X-Ray | Explain score breakdowns, layout blocks, and parser traps. |
| Role readiness | Match roles, model a target job, and expose skill gaps. |
| Truth-locked rewriting | Align bullets to a job description without inventing evidence. |
| Recruiter scan + interview | Check six-second readability and practice claim-linked questions. |
| Resume creator | Build a single-column resume and export ATS-friendly PDF or DOCX. |

Gemini is optional. Without a server key, deterministic heuristics keep local development and verification usable.

## Structure

```text
frontend/       Next.js App Router UI and browser-owned preferences
backend/        Express API, extractors, analysis modules, persistence
shared/types/   Frontend/backend TypeScript contracts
backend/supabase/migrations/  Durable schema and storage setup
docs/           API contracts, deployment notes, screenshots
```

The API uses `routes → controllers → services`. Supabase is used when configured; local JSON/binary storage supports development and isolated verification. See [API contracts](docs/API_CONTRACTS.md) and [deployment](docs/DEPLOYMENT.md).

Security defaults:

- Server credentials stay in `backend/.env`; the browser only receives the public API origin.
- Production CORS is origin-allowlisted; Helmet headers, compression, and tiered rate limits are enabled.
- Uploads are size- and type-limited; private portfolio targets are blocked before fetch.
- Profile PIN data stays browser-held and is protected with SHA-256; no account or OAuth is required.

## Quickstart

Requires Node.js 22+ and npm. From the repository root, run these four commands in PowerShell:

```powershell
npm ci
Copy-Item backend\.env.example backend\.env; Copy-Item frontend\.env.local.example frontend\.env.local
npm run dev:backend
npm run dev:frontend
```

Open `http://localhost:3001`. Leave Supabase and Gemini values blank for local mode. Put `GEMINI_API_KEY` only in `backend/.env`.

Useful checks:

```sh
npm test
npm run verify:all
```

`verify:all` typechecks both workspaces, builds the frontend, and runs 75 isolated backend API checks.

## Routes

`/` upload · `/home` workspace · `/profile` career profile · `/workspace/[resumeId]` analysis · `/creator` builder · `/settings` privacy controls.

## Environment

| Variable | Location | Purpose |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | `frontend/.env.local` | Public API origin, e.g. `http://localhost:5101/api` |
| `FRONTEND_URL` | `backend/.env` | Exact browser origin allowed in production |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Backend only | Durable database and private storage |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Backend only | Optional AI analysis |

## Deployment

1. Deploy the API from [`render.yaml`](render.yaml) and set Supabase, `FRONTEND_URL`, and optional Gemini secrets.
2. Deploy `frontend/` as the Vercel project root and set `NEXT_PUBLIC_API_URL` to the Render `/api` origin.
3. Apply the migrations listed in [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md), then run `npm run verify:all` before release.

## License

MIT. See [LICENSE](LICENSE).
