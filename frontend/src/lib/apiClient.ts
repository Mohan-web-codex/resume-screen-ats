import type {
  BulletRewriteRequest,
  BulletRewriteResponse,
  CreatorExportRequest,
  CreatorSaveResponse,
  ResumeDraft,
  ScanAutofillResponse,
  RoleSuggestionResponse,
  DreamJobRequest,
  DreamJobResponse,
  ParserXrayResponse,
  RecruiterScanResponse,
  ResumeRecord,
  ResumeSummary,
  RoleMatchResponse,
  SimulateAtsScoreRequest,
  SimulateAtsScoreResponse,
  SkillProjectRequest,
  SkillProjectsResponse,
  StressInterviewEvaluateRequest,
  StressInterviewEvaluation,
  StressInterviewStartResponse,
  UploadResponse,
  ProfileEvaluationResult,
  UserCareerProfile,
} from "@resume-screening/shared/types";
import { addCreatorResumeId, addOwnedResumeId } from "./settingsStore";

export interface HealthResponse {
  status: "ok";
  timestamp: string;
  databaseMode?: "neon" | "local" | "supabase";
  storageMode?: "neon-s3" | "local-fallback" | "supabase" | "local";
  executionMode?: "ai" | "heuristic";
}

const apiBaseUrl = (process.env.NEXT_PUBLIC_API_URL?.trim() || "http://localhost:5101/api").replace(/\/+$/u, "");
const responseCache = new Map<string, { expiresAt: number; value: unknown }>();
const inFlightGets = new Map<string, { promise: Promise<unknown>; controller: AbortController }>();

function requestHeaders(init?: RequestInit): Headers {
  const headers = new Headers(init?.headers);
  if (typeof window !== "undefined") {
    const key = window.sessionStorage.getItem("byokGeminiKey");
    if (key) headers.set("x-gemini-api-key", key);
  }
  return headers;
}

/**
 * Uses a 75s budget for heavy upload/OCR/AI endpoints and 25s for lightweight reads
 * so Render Free cold starts can wake cleanly without premature abort errors.
 */
function timeoutForPath(path: string): number {
  return /\/(?:upload|enrich-from-file|from-resume|scan-image|scan-url|match|dream-job|generate|rewrite|start|evaluate|simulate-score|sync-to-resume|save-and-analyze|export)(?:\/|$)/u.test(path)
    ? 75_000
    : 25_000;
}

function safeHttpMessage(message: string, status: number): string {
  if ([502, 503, 504].includes(status)) {
    return "The backend may be waking from sleep. Please retry in a moment.";
  }
  if (status >= 500) return "The service could not complete this request. Please retry in a moment.";
  const firstLine = message.split(/\r?\n/u, 1)[0]?.trim() ?? "";
  if (!firstLine || /(?:node_modules|internal\/| at \S+\s*\(|[A-Z]:\\|file:\/\/|\/(?:app|home|Users|workspace|tmp|var|etc|opt|root)\/|(?:localhost|127\.0\.0\.1)(?::\d+)?)/iu.test(firstLine)) {
    return `The request could not be completed (HTTP ${status}).`;
  }
  const safeMessage = firstLine.replace(/https?:\/\/[^\s"'<>]+/giu, "the service");
  return safeMessage.length <= 180 ? safeMessage : `The request could not be completed (HTTP ${status}).`;
}

export function safeErrorMessage(error: unknown, fallback = "The request could not be completed."): string {
  if (!(error instanceof Error)) return fallback;
  const message = error.message.split(/\r?\n/u, 1)[0]?.trim() ?? "";
  if (!message || /(?:node_modules|internal\/| at \S+\s*\(|[A-Z]:\\|file:\/\/|\/(?:app|home|Users|workspace|tmp|var|etc|opt|root)\/|(?:localhost|127\.0\.0\.1)(?::\d+)?|https?:\/\/)/iu.test(message)) return fallback;
  return message.length <= 180 ? message : fallback;
}

class ApiResponseError extends Error {}

async function fetchApi<T>(path: string, init: RequestInit | undefined, consume: (response: Response) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  const signal = init?.signal;
  let timedOut = false;
  let receivedResponse = false;
  const forwardAbort = () => controller.abort();
  if (signal?.aborted) controller.abort();
  else signal?.addEventListener("abort", forwardAbort, { once: true });
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutForPath(path));
  try {
    const response = await fetch(`${apiBaseUrl}${path}`, {
      ...init,
      headers: requestHeaders(init),
      signal: controller.signal,
    });
    receivedResponse = true;
    return await consume(response);
  } catch (error) {
    if (timedOut) {
      throw new Error("The backend is taking longer than expected, possibly waking from sleep. Please retry in a moment.");
    }
    if (signal?.aborted) throw new Error("The request was cancelled.");
    if (error instanceof ApiResponseError) throw error;
    if (receivedResponse) throw new Error("The backend returned an invalid response. Please retry in a moment.");
    throw new Error("The backend may be waking from sleep or temporarily unavailable. Please retry in a moment.");
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", forwardAbort);
  }
}

function cacheDuration(path: string): number {
  if (path === "/health") return 10_000;
  if (path === "/resumes") return 5_000;
  if (path.startsWith("/role-matcher/suggest?")) return 30_000;
  return 0;
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const method = (init?.method ?? "GET").toUpperCase();
  const cacheMs = method === "GET" ? cacheDuration(path) : 0;
  const cached = responseCache.get(path);
  if (cacheMs && cached && cached.expiresAt > Date.now()) return cached.value as T;
  if (cacheMs) {
    const pending = inFlightGets.get(path);
    if (pending) return pending.promise as Promise<T>;
  }

  const controller = new AbortController();
  const operation = (async () => {
    const result = await fetchApi(path, { ...init, signal: init?.signal ?? controller.signal }, async (response) => {
      if (!response.ok) {
        let message = `Request failed with HTTP ${response.status}.`;
        try {
          const body: unknown = await response.json();
          if (typeof body === "object" && body !== null && "error" in body && typeof body.error === "string") {
            message = body.error;
          }
        } catch {
          // Keep the HTTP status when the server does not return JSON.
        }
        throw new ApiResponseError(safeHttpMessage(message, response.status));
      }
      try {
        return await response.json() as T;
      } catch {
        throw new Error("The backend returned an invalid response.");
      }
    });
    if (cacheMs) responseCache.set(path, { expiresAt: Date.now() + cacheMs, value: result });
    if (method !== "GET") {
      responseCache.clear();
      inFlightGets.forEach(({ controller }) => controller.abort());
      inFlightGets.clear();
    }
    return result;
  })();
  if (cacheMs) inFlightGets.set(path, { promise: operation, controller });
  try {
    return await operation;
  } finally {
    if (cacheMs) inFlightGets.delete(path);
  }
}

export async function getHealth(signal?: AbortSignal): Promise<HealthResponse> {
  const result = await requestJson<HealthResponse>("/health", { signal });
  if (result.status !== "ok" || typeof result.timestamp !== "string") {
    throw new Error("Backend health check returned an invalid response.");
  }
  return result;
}

export function getResumes(): Promise<ResumeSummary[]> {
  return requestJson("/resumes");
}

export function getResume(resumeId: string): Promise<ResumeRecord> {
  return requestJson(`/resumes/${encodeURIComponent(resumeId)}`);
}

export function uploadResume(file: File): Promise<UploadResponse> {
  const form = new FormData();
  form.append("resume", file);
  return requestJson<UploadResponse>("/resumes/upload", { method: "POST", body: form }).then((result) => {
    addOwnedResumeId(result.resume.id);
    return result;
  });
}

export function scanCreatorImage(file: File): Promise<ScanAutofillResponse> {
  const form = new FormData();
  form.append("image", file);
  return requestJson("/creator/scan-image", { method: "POST", body: form });
}

export function scanCreatorUrl(url: string): Promise<ScanAutofillResponse> {
  return requestJson("/creator/scan-url", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url }),
  });
}

export async function exportCreatedResume(draft: ResumeDraft, format: "pdf" | "docx"): Promise<Blob> {
  return fetchApi("/creator/export", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ draft, format } satisfies CreatorExportRequest),
  }, async (response) => {
    if (!response.ok) {
      let message = `Resume export failed with HTTP ${response.status}.`;
      try {
        const body: unknown = await response.json();
        if (typeof body === "object" && body !== null && "error" in body && typeof body.error === "string") message = body.error;
      } catch {
        // Keep the HTTP status when the server does not return JSON.
      }
      throw new ApiResponseError(safeHttpMessage(message, response.status));
    }
    const blob = await response.blob();
    if (!blob.size) throw new Error("Resume export returned an empty file.");
    return blob;
  });
}

export function saveAndAnalyzeResume(draft: ResumeDraft): Promise<CreatorSaveResponse> {
  return requestJson<CreatorSaveResponse>("/creator/save-and-analyze", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ draft }),
  }).then((result) => {
    addOwnedResumeId(result.resume.id);
    addCreatorResumeId(result.resume.id);
    return result;
  });
}

export function deleteResume(resumeId: string): Promise<{ deleted: true }> {
  return requestJson(`/resumes/${encodeURIComponent(resumeId)}`, { method: "DELETE" });
}

export function getParserXray(resumeId: string): Promise<ParserXrayResponse> {
  return requestJson(`/parser-xray/${encodeURIComponent(resumeId)}`);
}

export function matchRoles(resumeId: string): Promise<RoleMatchResponse> {
  return requestJson(`/role-matcher/${encodeURIComponent(resumeId)}/match`, { method: "POST" });
}

export function suggestRoles(query: string): Promise<RoleSuggestionResponse> {
  return requestJson(`/role-matcher/suggest?q=${encodeURIComponent(query)}`);
}

export function analyzeDreamJob(resumeId: string, body: DreamJobRequest): Promise<DreamJobResponse> {
  return requestJson(`/role-matcher/${encodeURIComponent(resumeId)}/dream-job`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
}

export function simulateAtsScore(resumeId: string, body: SimulateAtsScoreRequest): Promise<SimulateAtsScoreResponse> {
  return requestJson(`/resumes/${encodeURIComponent(resumeId)}/simulate-score`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
}

export function generateSkillProjects(resumeId: string, body: SkillProjectRequest = {}): Promise<SkillProjectsResponse> {
  return requestJson(`/skill-projects/${encodeURIComponent(resumeId)}/generate`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
}

export function getSkillProjects(resumeId: string): Promise<SkillProjectsResponse> {
  return requestJson(`/skill-projects/${encodeURIComponent(resumeId)}`);
}

export function rewriteBullets(resumeId: string, body: BulletRewriteRequest): Promise<BulletRewriteResponse> {
  return requestJson(`/bullet-rewriter/${encodeURIComponent(resumeId)}/rewrite`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
}

export function getRecruiterScan(resumeId: string): Promise<RecruiterScanResponse> {
  return requestJson(`/recruiter-scan/${encodeURIComponent(resumeId)}`);
}

export function startStressInterview(resumeId: string, targetRole?: string): Promise<StressInterviewStartResponse> {
  return requestJson(`/stress-interview/${encodeURIComponent(resumeId)}/start`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ targetRole }),
  });
}

export function evaluateStressInterview(
  resumeId: string,
  body: StressInterviewEvaluateRequest,
): Promise<StressInterviewEvaluation> {
  return requestJson(`/stress-interview/${encodeURIComponent(resumeId)}/evaluate`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
}

export interface ProfileSyncResponse {
  resumeId: string;
  atsScore: number;
  profile: UserCareerProfile;
}

export function autoFillProfile(resumeId: string, existingProfile?: Partial<UserCareerProfile>): Promise<ProfileEvaluationResult> {
  return requestJson(`/profile/from-resume/${encodeURIComponent(resumeId)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(existingProfile ? { existingProfile } : {}),
  });
}

export function enrichProfileFromFile(
  file: File,
  mode: "create" | "merge",
  existingProfile?: Partial<UserCareerProfile>,
): Promise<ProfileEvaluationResult> {
  const form = new FormData();
  form.append("file", file);
  form.append("mode", mode);
  if (existingProfile) form.append("existingProfile", JSON.stringify(existingProfile));
  return requestJson("/profile/enrich-from-file", { method: "POST", body: form });
}

export function evaluateCareerProfile(profile: UserCareerProfile): Promise<ProfileEvaluationResult> {
  return requestJson("/profile/evaluate", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(profile),
  });
}

export function syncCareerProfile(profile: UserCareerProfile): Promise<ProfileSyncResponse> {
  return requestJson<ProfileSyncResponse>("/profile/sync-to-resume", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(profile),
  }).then((result) => {
    addOwnedResumeId(result.resumeId);
    return result;
  });
}

function pinHeaders(pinHash?: string): HeadersInit | undefined {
  return pinHash ? { "x-profile-pin-hash": pinHash } : undefined;
}

export function saveProfileVault(profile: UserCareerProfile, pinHash?: string): Promise<{ profile: UserCareerProfile }> {
  return requestJson(`/profile/vault/${encodeURIComponent(profile.id)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...pinHeaders(pinHash) },
    body: JSON.stringify(profile),
  });
}

export function loadProfileVault(profileId: string, pinHash?: string): Promise<{ profile: UserCareerProfile }> {
  return requestJson(`/profile/vault/${encodeURIComponent(profileId)}`, { headers: pinHeaders(pinHash) });
}

export function deleteProfileVault(profileId: string, pinHash?: string): Promise<{ deleted: true }> {
  return requestJson(`/profile/vault/${encodeURIComponent(profileId)}`, {
    method: "DELETE", headers: pinHeaders(pinHash),
  });
}

export async function downloadResumeFile(resumeId: string): Promise<Blob> {
  return fetchApi(`/resumes/${encodeURIComponent(resumeId)}/file`, undefined, async (response) => {
    if (!response.ok) {
      throw new ApiResponseError(safeHttpMessage(`Resume download failed with HTTP ${response.status}.`, response.status));
    }
    return response.blob();
  });
}
