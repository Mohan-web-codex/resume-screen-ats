# ResumeScreen

> Turn a resume into clear, evidence-backed next steps.

ResumeScreen is a local-first career intelligence workspace for reviewing resumes, understanding role fit, improving recruiter readability, and building a stronger career profile—without requiring an account.

[![Next.js](https://img.shields.io/badge/Next.js-App_Router-black?logo=next.js)](https://nextjs.org/) [![Express](https://img.shields.io/badge/Express-5-339933?logo=express&logoColor=white)](https://expressjs.com/) [![Neon](https://img.shields.io/badge/Neon-Postgres_%26_Storage-00E599?logo=postgresql&logoColor=black)](https://neon.tech/) [![Supabase](https://img.shields.io/badge/Supabase-Fallback-3ECF8E?logo=supabase&logoColor=white)](https://supabase.com/) [![CI](https://github.com/Mohan-web-codex/resume-screen-ats/actions/workflows/ci.yml/badge.svg)](https://github.com/Mohan-web-codex/resume-screen-ats/actions/workflows/ci.yml) [![License](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Live demo: coming soon — hosting is intentionally deferred.

[Quickstart](#quickstart) · [Architecture](#structure) · [Deployment](#deployment) · [API contracts](docs/API_CONTRACTS.md) · [Contributing](CONTRIBUTING.md)

## Project status

The core workflow is complete and locally verifiable. Gemini is optional; deterministic heuristics keep local development and the release checks usable without cloud credentials.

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

## Structure

```text
frontend/       Next.js App Router UI and browser-owned preferences
backend/        Express API, extractors, analysis modules, persistence
shared/types/   Frontend/backend TypeScript contracts
backend/supabase/migrations/  Durable schema and storage setup
docs/           API contracts, deployment notes, screenshots
```

The API uses `routes → controllers → services`. Persistence selects **Neon Postgres** (`DATABASE_URL` + optional S3-compatible **Neon Object Storage**) first, **Supabase** second, and local JSON/binary storage (`backend/.local-data/`) for offline development and isolated verification. Frontend deploys standalone on **Vercel**, and the Express API deploys on **Render** (`render.yaml`). See [API contracts](docs/API_CONTRACTS.md) and [deployment](docs/DEPLOYMENT.md).

Security defaults:

- Server credentials stay in `backend/.env`; the browser only receives the public API origin.
- Production CORS is origin-allowlisted; Helmet headers, compression, and tiered rate limits are enabled.
- Uploads are size- and type-limited (4 MB max across PDF, DOCX, PNG, JPG, and WEBP); private portfolio targets are blocked before fetch.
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

`verify:all` typechecks both workspaces, builds the frontend, and runs 78 isolated backend API checks.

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

Hosting is intentionally left for the project owner to configure later.

## Community

- [Contributing guide](CONTRIBUTING.md)
- [Security policy](SECURITY.md)
- [API contracts](docs/API_CONTRACTS.md)
- [Architecture overview](docs/ARCHITECTURE.md)
- [Deployment guide](docs/DEPLOYMENT.md)

## License

MIT. See [LICENSE](LICENSE).

- Verified Neon Postgres, Render API, and Vercel frontend deployment.

- Zero-account local-first workflow with optional SHA-256 PIN lock.

- Two-column PDFs preserve Column 1 before Column 2 reading order.
