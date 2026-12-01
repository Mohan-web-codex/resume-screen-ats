# Resume Screening Platform

TypeScript workspaces for the backend API, shared contracts, and the sample Next.js frontend.

## Development

Install dependencies once:

```sh
npm install
```

Start the backend and frontend in separate terminals:

```sh
npm run dev --workspace backend
```

```sh
npm run dev --workspace frontend -- --port 3001
```

The backend listens on `http://localhost:5101` by default. The frontend is at `http://localhost:3001`; its API URL is configured in `frontend/.env.local`.

## Verification

Run all typechecks, the frontend production build, and the self-contained backend API certification suite:

```sh
npm run verify:all
```

Run only the backend certification suite:

```sh
npm run verify:backend
```

The backend verifier uses an already reachable API at `VERIFY_BASE_URL`, if available. Otherwise it starts an isolated local backend, forces local storage and heuristic mode, waits for health, runs the test suite, and stops its child process. To require an externally managed server rather than auto-starting one, set `VERIFY_FORCE_EXTERNAL=1`. In PowerShell:

```powershell
$env:VERIFY_BASE_URL = "http://127.0.0.1:5101/api"
$env:VERIFY_FORCE_EXTERNAL = "1"
npm run verify:backend
```

The suite creates and deletes its own records and checks local-store integrity.

## Configure live services

In PowerShell, create local environment files from the examples:

```powershell
if (-not (Test-Path backend\.env)) { Copy-Item backend\.env.example backend\.env }
if (-not (Test-Path frontend\.env.local)) { Copy-Item frontend\.env.local.example frontend\.env.local }
```

Set `GEMINI_API_KEY` in `backend/.env` to enable Gemini; without a key, deterministic heuristic responses remain available. To use Supabase, set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in `backend/.env` and apply the SQL migrations in `backend/supabase/migrations/`. Never commit real keys.

See [API contracts](./docs/API_CONTRACTS.md) and [build order](./docs/BUILD_ORDER.md) for backend endpoints and module architecture.
