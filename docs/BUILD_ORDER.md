# Build Order

Phase 1 backend modules and the Smart Resume Creator are implemented. The sequence below records the project architecture and verification order.

1. **Resume ingestion (`resumes`)** - PDF/DOCX extraction, parser traps, persistence, and file downloads.
2. **Parser X-Ray (`parser-xray`)** - ATS parsability score, extracted content, layout summary, and trap explanations.
3. **Role matcher (`role-matcher`)** - role suggestions, resume matching, and dream-role skill gaps.
4. **Skill projects (`skill-projects`)** - scoped 3-7 day proof-of-skill projects.
5. **Bullet rewriter (`bullet-rewriter`)** - job-description alignment with truth-locked metrics.
6. **Recruiter scan (`recruiter-scan`)** - scanability, anchor, dense-text, and quantified-metric checks.
7. **Stress interview (`stress-interview`)** - claim-targeted questions and answer evaluation.
8. **Resume creator (`resume-creator`)** - image/portfolio autofill, manual draft export, and save-and-analyze.

Shared API contracts live in `docs/API_CONTRACTS.md`. Run `npm run verify:all` from the repository root to typecheck both workspaces, build the frontend, and run backend end-to-end certification.
