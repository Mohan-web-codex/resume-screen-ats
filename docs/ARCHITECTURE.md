# Architecture Overview

- **Frontend (`frontend/`):** Standalone Next.js App Router on Vercel (`@/lib/uploadLimits` at 4 MB, browser-local Career Profile + optional SHA-256 PIN lock).
- **Backend (`backend/`):** Express 5 API on Render (`routes → controllers → services`), supporting PDF, DOCX (headers/footers/textboxes), and OCR image ingestion.
- **Contracts (`shared/types/`):** Shared TypeScript interfaces for resumes, profiles, and all analysis modules.
- **Persistence Priority:** Neon Postgres (`DATABASE_URL`) + S3-compatible Neon Object Storage (`neon-s3`) or local binary fallback (`local-fallback`) → Supabase (`supabase`) → local `.local-data/` (`local`).

- Frontend uses standalone @/lib/uploadLimits (4 MB) for Vercel builds.

- Legacy .doc (OLE2) and encrypted PDFs return HTTP 422 guidance.
