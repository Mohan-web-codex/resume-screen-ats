# Contributing to ResumeScreen

Thanks for helping improve ResumeScreen. Keep changes focused, evidence-based, and easy to verify.

## Development setup

1. Install Node.js 22+ and npm.
2. Follow the [README quickstart](README.md#quickstart).
3. Leave Supabase and Gemini credentials blank unless a change specifically requires them.

## Before opening a pull request

Run the checks from the repository root:

```sh
npm test
npm run verify:all
```

Also review `git status` and confirm local environment files, generated data, and credentials are not staged.

## Pull requests

- Explain the user-facing outcome and the files that changed.
- Include tests or verification evidence for behavior changes.
- Include before/after screenshots for visual changes.
- Do not commit `.env` files, API keys, personal resumes, or generated local storage.
- Keep unrelated formatting or dependency changes out of the pull request.

## Commit style

Use a short imperative subject, such as `fix: reject malformed profile uploads` or `docs: clarify local setup`.

- Run npm run verify:all before opening a pull request.

- Keep frontend and backend typechecks passing with zero warnings.
