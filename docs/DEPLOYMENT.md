# Deployment

ResumeScreen is a monorepo. Deploy the Express API to Render and the Next.js app to Vercel. Use **Neon Postgres** (and optional **Neon Object Storage**) as the primary durable backend, with Supabase as a fallback and `backend/.local-data/` for local development and isolated verification.

## 1. Prepare Neon (Primary) or Supabase (Fallback)

### Neon Postgres + Optional Neon Object Storage
1. Create a Neon project and copy your **direct (unpooled)** `DATABASE_URL` for migrations and your **pooled** `DATABASE_URL` for Render runtime.
2. Apply the sanitized SQL migrations (`001`–`004`) idempotently:
   ```powershell
   $env:DATABASE_URL="postgresql://..."
   npm run db:migrate:neon --workspace backend
   ```
3. (Optional) Configure S3-compatible **Neon Object Storage** (`NEON_STORAGE_ENDPOINT`, `NEON_STORAGE_BUCKET`, `NEON_STORAGE_REGION`, `NEON_STORAGE_ACCESS_KEY_ID`, `NEON_STORAGE_SECRET_ACCESS_KEY`) to persist original uploaded binaries across Render restarts. Without S3 credentials, `storageMode` uses `local-fallback` while metadata and extracted text remain in Neon Postgres.

### Supabase Fallback

1. Create a Supabase project and open its SQL Editor.
2. Run the migrations in order:
   - `backend/supabase/migrations/001_core_resumes.sql`
   - `backend/supabase/migrations/002_phase1_modules.sql`
   - `backend/supabase/migrations/003_career_profile.sql`
   - `backend/supabase/migrations/004_image_resume_types.sql`
3. Migration `001` creates the private `resumes` Storage bucket. If the bucket was not created, create a private bucket named `resumes` in Storage.
4. From **Project Settings → API**, copy the project URL and the service-role key. Keep the service-role key on the backend only; never put it in Vercel or a `NEXT_PUBLIC_` variable.

Migration `004` updates an existing database's resume file-type constraint to allow PNG, JPEG, and WEBP uploads. It is safe to run after `001`, including on a fresh project.

## 2. Deploy the API to Render

1. Connect the repository to Render and create a Blueprint from the root `render.yaml`.
2. The Blueprint builds with `npm ci && npm run build --workspace backend`, starts with `npm run start --workspace backend`, and checks `/api/health`.
3. Set these service environment variables in Render:
   - `DATABASE_URL`: your Neon Postgres connection string (preferred), or leave unset to use Supabase.
   - `NEON_STORAGE_*` (optional): S3-compatible Neon Object Storage endpoint, bucket, region, and credentials.
   - `FRONTEND_URL`: comma-separated list of allowed frontend origins (no paths or trailing slashes), e.g. `https://your-app.vercel.app,https://www.yourdomain.com`.
   - `GEMINI_API_KEY`: optional. Leave it unset to use deterministic heuristic analysis.
   - `GEMINI_MODEL`: defaults to `gemini-2.5-flash` in the Blueprint; change it to a model available to your API key if needed.
4. Keep `PORT`, `NODE_ENV`, and `SUPABASE_STORAGE_BUCKET` as configured by the Blueprint. Render provides the runtime port where applicable.
5. Wait for `/api/health` to return `{"status":"ok", ...}` before deploying the frontend.

The backend permits requests from the configured `FRONTEND_URL`. For a custom domain, use that exact HTTPS origin. If you also use a Vercel preview domain, update the backend CORS configuration to allow that origin before relying on preview deployments; do not make CORS permissive in production.

## 3. Deploy the frontend to Vercel

1. Import the same repository into Vercel and set the project root directory to `frontend`.
2. Set the only required frontend environment variable:
   - `NEXT_PUBLIC_API_URL`: the Render API origin with `/api`, for example `https://resume-screen-ats-api.onrender.com/api`.
3. Deploy using the Next.js framework defaults. The frontend build must not receive Supabase credentials or the Gemini server key.
4. Set the final Vercel origin as `FRONTEND_URL` in Render and redeploy the backend if the origin changes.

An optional Gemini BYOK key entered in Workspace Settings stays in that browser tab's `sessionStorage` and is sent only in a request header. It is not required for deployment.

## 4. Verify Live Health Check & Multi-Origin CORS

- **Health check (`GET /api/health`):** Confirm HTTP `200` with `{"status":"ok","databaseMode":"neon","storageMode":"neon-s3"|"local-fallback","executionMode":"ai"|"heuristic"}` and zero secret fields.
- **CORS preflight:** Verify `Origin` matching any comma-separated origin in `FRONTEND_URL` returns `Access-Control-Allow-Origin` and `403` for disallowed origins.
- Open the Vercel site and test PDF, DOCX, and image uploads (note: Render Free cold starts may take ~30s on the first request).
- Run `npm run verify:all` locally before release. It forces isolated local/heuristic mode and cleans up all generated test data.

- **OCR memory guard:** Image uploads are pre-downscaled (`<= 1800px` wide) and queued sequentially (`25s` worker TTL) to stay within Render's 512 MB RAM tier.

- Run npm run db:migrate:neon --workspace backend with direct DATABASE_URL.
