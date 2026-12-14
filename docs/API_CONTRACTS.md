# Resume Screen API Contracts

Base URL: `http://localhost:5101/api` (or the configured backend port). JSON requests use `Content-Type: application/json`. Uploads use `multipart/form-data`. Module response payloads are runtime-validated against Zod schemas.

Current modules: `resumes`, `parser-xray`, `role-matcher`, `skill-projects`, `bullet-rewriter`, `recruiter-scan`, `stress-interview`, `resume-creator`, and `career-profile`.

## Shared response and error conventions

- `executionMode` is `"ai"` when the response was generated and validated by the configured Gemini model; it is `"heuristic"` when deterministic logic was used, including when Gemini is unavailable, times out, returns invalid JSON, or fails schema validation.
- Errors are JSON: `{ "error": "message" }`. Request-validation errors may also include a `details` object from Zod.
- Common statuses: `400` malformed or invalid input, unsupported upload extension, invalid UUID, or corrupt upload; `403` disallowed browser origin; `404` resource/route not found; `413` body or upload exceeds its limit; `429` rate limit exceeded; `500` unexpected server failure.
- Creator URL scanning can additionally return `415` for non-HTML, `502` for upstream fetch failures, and `504` for timeout. Private or loopback URL targets return `400`.
- Helmet security headers are enabled, `X-Powered-By` is omitted, and compressible responses use content negotiation. API requests have a shared rate limit with stricter tiers for AI analysis, uploads, and portfolio URL scans. Request method, path, status, and duration are logged without query strings.

## System

### `GET /health`

No request body.

`200`:

```json
{
  "status": "ok",
  "timestamp": "ISO-8601 timestamp",
  "databaseMode": "local",
  "executionMode": "heuristic"
}
```

`databaseMode` is `"local"` or `"supabase"`; `executionMode` is `"ai"` or `"heuristic"`.

## Resumes

### `POST /resumes/upload`

Multipart field `resume`: a PDF, DOCX, PNG, JPG, JPEG, or WEBP file, at most 4 MB. Extension, MIME type, and file signature must agree. Image resumes are OCR-processed and include an `image_only_resume` parser notice.

`201` returns `{ "resume": ResumeRecord, "executionMode": "ai" | "heuristic" }`.

`ResumeRecord` contains:

- `id`, `fileName`, `fileType`, `fileSize`, `pageCount`, `storagePath`
- `rawText`, `extractedPages[]` (`page`, `text`, `blocks[]`, `pageWidth`, `pageHeight`)
- `parserTraps[]` (`severity`, `type`, `page`, `snippet`, `fixAdvice`)
- `parsedProfile` (`contact`, `summary`, `skills`, `experience`, `projects`, `education`)
- `selectedDreamJob`, `createdAt`, `updatedAt`

Each extracted block contains `id`, `page`, `text`, `x`, `y`, `width`, `height`, `fontSize`, `fontName`, `pageWidth`, and `pageHeight`. Parser trap types include `scanned_page`, `low_text`, `column_collision`, `header_footer`, `icon_character`, `table_layout`, `embedded_image`, and `image_only_resume`.

Errors: `400` missing/invalid/corrupt or mismatched file; `413` file larger than 4 MB.

### `GET /resumes`

No body. Returns `200` with a newest-first array of lightweight summaries:

```ts
{
  id: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  pageCount: number;
  selectedDreamJob: string | null;
  createdAt: string;
  updatedAt: string;
}[]
```

The list excludes `rawText`, `extractedPages`, `parserTraps`, and `parsedProfile`.

### `GET /resumes/:id`

Returns `200` with the full `ResumeRecord`; `404` if no record exists.

### `GET /resumes/:id/file`

Returns `200` with the stored original PDF, DOCX, or image bytes, its original `Content-Type`, and `Content-Disposition: inline`. Errors: `400` invalid UUID; `404` missing resume or file.

### `DELETE /resumes/:id`

Returns `200` with `{ "deleted": true }`. Deletes the resume, associated module records, and stored binary. Errors: `400` invalid UUID; `404` unknown resume.

### `POST /resumes/:id/simulate-score`

Optional JSON body:

```ts
{
  skills?: string[];       // at most 100; each 1–80 characters
  bullets?: string[];      // at most 50; each 1–2000 characters
  targetRole?: string;     // 2–120 characters
}
```

`200`:

```ts
{
  targetRole: string;
  score: number;            // 0–100
  scoreBreakdown: {
    overall: number;
    categories: {
      key: "parsabilityFormatting" | "sectionCompletenessContact" |
           "skillDensityIndexing" | "impactBulletQuality";
      label: string;
      weight: 30 | 20 | 25;
      score: number;        // 0–100
      weightedPoints: number;
    }[];                    // four weighted categories
  };
  matchScore: number;       // 0–100
  hiringProbability: number;// 0–95
  probabilityBand: "High" | "Moderate" | "Stretch" | "Low";
  probabilityDrivers: string[];
  realtimeRequiredSkills: { core: string[]; trendingInDemand: string[]; niceToHave: string[] };
  projectedSkills: string[];
  executionMode: "heuristic";
}
```

Errors: `400` invalid input/UUID; `404` missing resume.

## Resume analysis

### `GET /parser-xray/:resumeId`

Returns `200` with `resumeId`, `atsParsabilityScore` (0–100), the weighted `scoreBreakdown` described above, `rawText`, `parsedProfile`, `layoutSummary` (`pageCount`, `blockCount`, `averageBlocksPerPage`), `parserTraps[]`, and `executionMode: "heuristic"`. Errors: `400` invalid UUID; `404` missing resume.

### `GET /recruiter-scan/:resumeId`

Returns `200` with `resumeId`, `topThirdAnchorScore` (0–100), `fPatternScannabilityScore` (0–100), `quantifiedMetricRatio` (0–1), `denseParagraphs[]` (`page`, `text`, `wordCount`, `lineCount`), `spotlightZones[]` (`page`, `label`, `type: "anchor" | "dense_warning"`), and `executionMode: "heuristic"`. Errors: `400` invalid UUID; `404` missing resume.

## Role matching

### `GET /role-matcher/suggest?q=...`

Query parameter `q` is required, trimmed, and 1–100 characters. `200`:

```ts
{
  suggestions: { title: string; aliases: string[]; matchScore: number }[]; // max 8; score 0–100
}
```

Errors: `400` missing or invalid `q`.

### `POST /role-matcher/:resumeId/match`

No body. Returns `200` with at most five best-fit roles and `executionMode: "heuristic"`. Each role has `roleTitle`, `matchScore` (0–100), `hiringProbability` (0–95), `probabilityBand`, three `probabilityDrivers`, `matchingSkills[]`, `missingSkills[]`, `realtimeRequiredSkills` (`core`, `trendingInDemand`, `niceToHave`), and `rationale`. Errors: `400` invalid UUID; `404` missing resume.

### `POST /role-matcher/:resumeId/dream-job`

JSON body:

```ts
{ targetRole: string; jobDescription?: string }
```

`targetRole` is 2–120 characters; `jobDescription` is optional and up to 12,000 characters. `200` response:

```ts
{
  targetRole: string;
  matchScore: number;
  hiringProbability: number; // 0–95
  probabilityBand: "High" | "Moderate" | "Stretch" | "Low";
  probabilityDrivers: string[];
  realtimeRequiredSkills: { core: string[]; trendingInDemand: string[]; niceToHave: string[] };
  matchedSkills: string[];
  missingCoreSkills: string[];
  missingTrendingSkills: string[];
  missingNiceToHave: string[];
  readinessScore: number;
  upgradeSteps: string[];
  executionMode: "ai" | "heuristic";
}
```

Unknown catalog roles use configured Gemini skill inference or deterministic JD/title inference. The selected role is saved to the resume. Errors: `400` invalid body/UUID; `404` missing resume.

## Skills and rewriting

### `POST /skill-projects/:resumeId/generate`

Optional JSON body:

```ts
{ targetRole?: string; missingSkills?: string[] }
```

`targetRole` is 2–120 characters; `missingSkills` contains at most 30 nonempty strings of at most 80 characters. `200` returns `{ projects: SkillProject[], executionMode }`. Each project contains `id`, `resumeId`, `title`, `objective`, `targetRole`, `skills[]`, `durationDays` (3–7), `architectureOverview`, `dailyMilestones[]` (`day`, `milestone`), `deliverables[]`, `draftBullet`, and `createdAt`. Generation returns 2–3 scoped projects.

### `GET /skill-projects/:resumeId`

Returns `200` with `{ projects: SkillProject[], executionMode }`. Errors for both project endpoints: `400` invalid body/UUID; `404` missing resume.

### `POST /bullet-rewriter/:resumeId/rewrite`

JSON body:

```ts
{ jobDescription: string; bullets?: string[] }
```

`jobDescription` is 5–20,000 characters. Optional `bullets` has at most 30 strings, each 3–1,000 characters; omitted bullets are taken from the resume. `200` returns `{ rewrites: BulletRewriteItem[], executionMode }`, where each item is `{ originalBullet, rewrittenBullet, placeholders: string[], alignmentRationale }`. New numeric facts are rejected; absent measurable impact is marked with an editable `[add ...]` placeholder. Errors: `400` invalid body/UUID; `404` missing resume.

## Stress interview

### `POST /stress-interview/:resumeId/start`

Optional JSON body `{ targetRole?: string }`; `targetRole`, when present, is 2–120 characters. `200` returns:

```ts
{
  sessionId: string;
  questions: {
    questionId: string;
    claim: string;
    question: string;
    difficulty: "moderate" | "challenging" | "deep_dive";
  }[]; // exactly 6
  executionMode: "ai" | "heuristic";
}
```

### `POST /stress-interview/:resumeId/evaluate`

JSON body:

```ts
{
  sessionId: string; // UUID returned from /start
  answers: { questionId: string; answer: string }[]; // 1–6 answers
}
```

Each answer has a UUID `questionId` from the session and an answer of at most 8,000 characters. `200` returns `sessionId`, `evaluations[]` (`questionId`, `claim`, `technicalDepthScore` 0–100, `defensibility: "defensible" | "needs_depth" | "red_flag"`, `feedback`), `claimsToRevise[]`, and `executionMode`. Errors: `400` invalid body/UUID or question IDs not in the session; `404` missing resume/session.

## Smart Resume Creator

### `POST /creator/scan-image`

Multipart field `image`: `.png`, `.jpg`, `.jpeg`, `.webp`, `.pdf`, or `.docx`, at most 4 MB. Image files use pooled local Tesseract English OCR; PDF/DOCX use the shared text/layout extractor. `200` returns:

```ts
{
  extractedText: string;
  suggestedPatch: Partial<ResumeDraft>;
  detectedSection: string;
  executionMode: "ai" | "heuristic";
}
```

Errors: `400` missing, unsupported, or invalid document; `413` over 4 MB.

### `POST /creator/scan-url`

JSON body `{ url: string }`; accepts public `http://` or `https://` URLs only. Loopback/private addresses, private DNS answers, redirects, embedded credentials, local hostnames, and social-code platform domains are rejected. The vetted DNS address is pinned for the outbound request to prevent a DNS-rebinding lookup between validation and connection. The request has an 8-second total timeout and 2 MB HTML limit. `200` returns the same `ScanAutofillResponse` shape as image scanning; extracted portfolio text maps title/description, skills, project names, and a personal-site URL into the draft. Errors: `400` invalid URL/private host; `413` response over 2 MB; `415` non-HTML response; `502` upstream failure; `504` timeout.

### `POST /creator/export`

JSON body `{ draft: ResumeDraft; format: "pdf" | "docx" }`. The full `ResumeDraft` shape is:

```ts
{
  personal: {
    fullName: string; headline: string; email: string; phone: string;
    location: string; portfolioUrl: string;
  };
  summary: string;
  skills: { category: string; items: string[] }[];
  experience: {
    id: string; role: string; organization: string; location: string;
    startDate: string; endDate: string; current: boolean; bullets: string[];
  }[];
  projects: {
    id: string; name: string; role: string; techStack: string[];
    link: string; bullets: string[];
  }[];
  education: {
    id: string; degree: string; institution: string; location: string;
    startDate: string; endDate: string; score: string; coursework: string[];
  }[];
  certifications: {
    id: string; name: string; issuer: string; date: string; credentialId: string;
  }[];
  achievements: {
    id: string; title: string; organizer: string; date: string;
    category: "hackathon" | "award" | "publication" | "milestone" | "other";
    description: string;
  }[];
  activities: {
    id: string; role: string; organization: string; dates: string; description: string;
  }[];
}
```

`200` returns binary content with `Content-Disposition: attachment; filename="resume.pdf"` or `resume.docx`. PDF is single-column Letter with standard Helvetica fonts and automatic page flow; DOCX uses paragraphs/headings/bullets without layout tables. Errors: `400` invalid format/draft; `413` JSON request exceeds 2 MB.

### `POST /creator/save-and-analyze`

JSON body `{ draft: ResumeDraft }` using the same full schema as export. The generated ATS-clean PDF is sent directly through the existing resume extraction and persistence pipeline. `201` returns `{ resume: ResumeRecord, executionMode }`, so clients can open `/workspace/:resumeId`. Errors: `400` invalid draft or failed PDF extraction; `413` body exceeds 2 MB.

## Career Profile

The shared contracts `WorkingStatusType`, `WorkModeType`, `UserCareerProfile`, `MissingProfileField`, and `ProfileEvaluationResult` are exported from `shared/types/index.ts`. The vault is browser-keyed and does not create authentication accounts. Optional PIN protection uses a client-computed SHA-256 hex digest in `x-profile-pin-hash`; the server stores only this digest and never includes it in responses.

### `POST /profile/from-resume/:resumeId`

Optional JSON body:

```ts
{ existingProfile?: Partial<UserCareerProfile> }
```

Nested `personal` and `workingStatus` values may also be partial. Explicitly supplied values are preserved while extracted resume details fill remaining profile fields. Optional `x-gemini-api-key` overrides the configured Gemini key for this request only; when absent, the configured key is used, otherwise deterministic extraction is used. AI output is Zod-validated and falls back to heuristic extraction if generation fails.

`200` returns `ProfileEvaluationResult`:

```ts
{
  profile: UserCareerProfile;
  extractedFields: string[]; // dot paths such as "personal.email", "skills"
  missingFields: {
    key: string;
    group: "personal" | "working_status" | "background";
    label: string;
    prompt: string;
    inputType: "text" | "date" | "select" | "multiselect" | "number" | "textarea";
    options?: string[];
    requiredForAccuracy: boolean;
  }[];
  completenessPercent: number; // 0–100
  executionMode: "ai" | "heuristic";
}
```

`UserCareerProfile` includes UUID `id`; `personal` (full name, headline, date of birth, optional age, gender, email, phone, location, nationality, work authorization, languages, portfolio URL); `workingStatus` (status, current role/organization, experience years, notice period, work mode, target role, expected compensation); `summary`, `skills`, `experience[]`, `projects[]`, `education[]`, `certifications[]`, `achievements[]`, nullable `linkedResumeId`, and ISO `updatedAt`. Working-status values are `student_fresher`, `employed_fulltime`, `employed_parttime`, `internship`, `freelance`, `actively_looking`, `career_break`, or empty. Work-mode values are `On-site`, `Hybrid`, `Remote`, `Open to All`, or empty. Achievement categories are `hackathon`, `award`, `publication`, `milestone`, and `other`.

Errors: `400` invalid UUID/body/header; `404` resume not found; `413` body exceeds 2 MB.

### `POST /profile/enrich-from-file`

Multipart fields: `file` (PDF, DOCX, PNG, JPG, JPEG, or WEBP, at most 4 MB), `mode` (`"create"` or `"merge"`), and optional `existingProfile` (JSON-encoded partial `UserCareerProfile`). Merge mode requires `existingProfile`; non-empty user-entered personal and working-status values are retained while skills and background records are merged and deduplicated. It extracts document text/OCR, validates structured AI output when available, and otherwise uses deterministic extraction.

`200` returns the same `ProfileEvaluationResult` shape as `/profile/from-resume/:resumeId`. Errors: `400` invalid file/body or missing profile for merge mode; `413` file larger than 4 MB.

### `POST /profile/evaluate`

JSON body is a complete `UserCareerProfile`. The server recomputes age from a valid `YYYY-MM-DD` date of birth and reports profile gaps without running AI. `200` returns `ProfileEvaluationResult` with `extractedFields: []` and `executionMode: "heuristic"`. Errors: `400` invalid profile; `413` request body exceeds 2 MB.

### `POST /profile/sync-to-resume`

JSON body is a complete `UserCareerProfile`. Converts its resume-relevant fields to the shared ATS-clean creator draft format, ingests/analyzes the generated PDF through the existing pipeline, and links the resulting resume ID to the returned profile.

`201`:

```ts
{ resumeId: string; atsScore: number; profile: UserCareerProfile }
```

Errors: `400` invalid profile or generated PDF; `413` request body exceeds 2 MB.

### `PUT /profile/vault/:profileId`

`profileId` must be a UUID and match the profile body's `id`. JSON body is a complete `UserCareerProfile`. Optional `x-profile-pin-hash` must be a 64-character SHA-256 hex string. Creates or updates the browser-keyed profile in Supabase when the career profile table is available, otherwise in the local JSON vault. An existing PIN-protected profile requires the matching digest to update; a new digest may be supplied when creating or locking an unprotected profile.

`200`: `{ profile: UserCareerProfile }`. The stored digest is never returned. Errors: `400` invalid UUID/body/header or mismatched profile ID; `401` locked profile with absent/incorrect PIN digest; `413` request body exceeds 2 MB.

### `GET /profile/vault/:profileId`

Optional `x-profile-pin-hash` must be a 64-character SHA-256 hex string when supplied. Unlocked profiles return without a PIN; locked profiles require the matching digest.

`200`: `{ profile: UserCareerProfile }`. Errors: `400` invalid UUID/header; `401` `{ "error": "Profile PIN required or invalid", "code": "PROFILE_LOCKED" }`; `404` profile not found.

### `DELETE /profile/vault/:profileId`

Optional `x-profile-pin-hash`; a matching digest is required for a locked profile. `200`: `{ "deleted": true }`. Errors: `400` invalid UUID/header; `401` locked profile with absent/incorrect digest; `404` profile not found.

## TypeScript contracts

Shared declarations are exported from `shared/types/index.ts`; creator-specific schemas are in `shared/types/creator.types.ts`, and resume/module payloads are in `shared/types/resume.types.ts` and `shared/types/module.types.ts`.

## Health & Upload Error Codes

- `GET /api/health`: returns `{ status: "ok", timestamp, databaseMode, storageMode, executionMode }`.
- `422 Unprocessable Entity`: returned on password-protected/corrupt PDFs and legacy `.doc` (OLE2) uploads with actionable export guidance.

- GET /api/resumes/:id/file returns the original binary when stored.

- Multi-origin CORS trims and normalizes comma-separated FRONTEND_URL entries.
