# Security Policy

## Supported versions

Security fixes target the current `main` branch.

## Reporting a vulnerability

Please do not publish sensitive vulnerability details in a public issue. Use GitHub's private vulnerability reporting for this repository when available. If it is not enabled, contact the repository owner privately through GitHub with:

- a concise description of the issue;
- affected files, routes, or configuration;
- reproducible steps or a minimal proof of concept; and
- the likely impact.

Do not include real credentials, private resumes, or personal data in a report.

## Handling secrets

Keep backend credentials in `backend/.env` and never expose them through `NEXT_PUBLIC_*` variables, screenshots, logs, commits, or pull requests. Local storage under `backend/.local-data/` is for development and verification only.

- Never commit .env, .env.local, .local-data/, or designref/ files.

- Private/loopback portfolio URLs are blocked before external fetch.
