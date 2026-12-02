# Deployment

ResumeScreen is a monorepo. Deploy the Express API to Render and the Next.js app to Vercel. Use Supabase for durable resume records and private file storage; the backend's JSON/binary store is intended for local development and isolated verification.

## 1. Prepare Supabase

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
   - `SUPABASE_URL`: your Supabase project URL.
   - `SUPABASE_SERVICE_ROLE_KEY`: the private service-role key.
   - `FRONTEND_URL`: the exact deployed frontend origin, such as `https://your-app.vercel.app` (no path or trailing slash).
   - `GEMINI_API_KEY`: optional. Leave it unset to use deterministic heuristic analysis.
   - `GEMINI_MODEL`: defaults to `gemini-4-hydrogen` in the Blueprint; change it to a model available to your API key if needed.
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

## 4. Verify the deployment

- Open the Vercel site and test PDF, DOCX, and image uploads.
- Check the Render `/api/health` endpoint for API health and storage/execution mode.
- Run `npm run verify:all` locally before release. It forces isolated local/heuristic mode, does not use Supabase, and removes its generated test data.

