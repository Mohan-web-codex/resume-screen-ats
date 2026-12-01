# Resume Screen API Contracts

Base URL: `http://localhost:5101/api` (or the configured backend port). JSON requests use `Content-Type: application/json`. Uploads use `multipart/form-data`. Module response payloads are runtime-validated against Zod schemas.

Current modules: `resumes`, `parser-xray`, `role-matcher`, `skill-projects`, `bullet-rewriter`, `recruiter-scan`, `stress-interview`, and `resume-creator`.

## Shared response and error conventions

- `executionMode` is `"ai"` when the response was generated and validated by the configured Gemini model; it is `"heuristic"` when deterministic logic was used, including when Gemini is unavailable, times out, returns invalid JSON, or fails schema validation.
- Errors are JSON: `{ "error": "message" }`. Request-validation errors may also include a `details` object from Zod.
- Common statuses: `400` malformed or invalid input, unsupported upload extension, invalid UUID, or corrupt upload; `404` resource/route not found; `413` body or upload exceeds its limit; `500` unexpected server failure.
- Creator URL scanning can additionally return `415` for non-HTML, `502` for upstream fetch failures, and `504` for timeout. Private or loopback URL targets return `400`.
- Responses include `X-Powered-By` per Express defaults and request duration is logged in the backend process.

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

Multipart field `resume`: a PDF or DOCX file, at most 5 MB.

`201` returns `{ "resume": ResumeRecord, "executionMode": "ai" | "heuristic" }`.

`ResumeRecord` contains:

- `id`, `fileName`, `fileType`, `fileSize`, `pageCount`, `storagePath`
- `rawText`, `extractedPages[]` (`page`, `text`, `blocks[]`, `pageWidth`, `pageHeight`)
- `parserTraps[]` (`severity`, `type`, `page`, `snippet`, `fixAdvice`)
- `parsedProfile` (`contact`, `summary`, `skills`, `experience`, `projects`, `education`)
- `selectedDreamJob`, `createdAt`, `updatedAt`

Each extracted block contains `id`, `page`, `text`, `x`, `y`, `width`, `height`, `fontSize`, `fontName`, `pageWidth`, and `pageHeight`. Parser trap types are `scanned_page`, `low_text`, `column_collision`, `header_footer`, `icon_character`, `table_layout`, and `embedded_image`.

Errors: `400` missing/invalid/corrupt PDF or DOCX; `413` file larger than 5 MB.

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

Returns `200` with the stored original PDF or DOCX bytes, its original `Content-Type`, and `Content-Disposition: inline`. Errors: `400` invalid UUID; `404` missing resume or file.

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

Multipart field `image`: `.png`, `.jpg`, `.jpeg`, or `.webp`, at most 5 MB. OCR is local Tesseract English recognition. `200` returns:

```ts
{
  extractedText: string;
  suggestedPatch: Partial<ResumeDraft>;
  detectedSection: string;
  executionMode: "ai" | "heuristic";
}
```

Errors: `400` missing, unsupported, or invalid image; `413` over 5 MB.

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

## TypeScript contracts

Shared declarations are exported from `shared/types/index.ts`; creator-specific schemas are in `shared/types/creator.types.ts`, and resume/module payloads are in `shared/types/resume.types.ts` and `shared/types/module.types.ts`.
