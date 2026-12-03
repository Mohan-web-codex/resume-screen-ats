# ResumeScreen Copilot instructions

- For every UI, frontend, or design task, read and follow both `.github/skills/taste-skill/SKILL.md` and `.github/skills/impeccable/SKILL.md` before editing. Follow their referenced playbooks and supporting files when applicable.
- Preserve compatibility with `docs/API_CONTRACTS.md` and shared request/response definitions in `shared/types/`.
- Do not add authentication or login flows, OAuth buttons, or LinkedIn/GitHub profile URL fields or scrapers.
- Never expose backend secrets, environment values, server paths, or private credentials in `frontend/`. Only `NEXT_PUBLIC_API_URL` may be referenced by frontend code.
