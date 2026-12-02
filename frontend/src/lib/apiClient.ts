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
  databaseMode?: "local" | "supabase";
  executionMode?: "ai" | "heuristic";
}

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5101/api";
const responseCache = new Map<string, { expiresAt: number; value: unknown }>();
const inFlightGets = new Map<string, { promise: Promise<unknown>; controller: AbortController }>();

function requestHeaders(init?: RequestInit): Headers {
  const headers = new Headers(init?.headers);
  if (typeof window !== "undefined") {
    const key = sessionStorage.getItem("byokGeminiKey");
    if (key) headers.set("x-gemini-api-key", key);
  }
  return headers;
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
    const response = await fetch(`${apiBaseUrl}${path}`, {
      ...init,
      headers: requestHeaders(init),
      signal: init?.signal ?? controller.signal,
    });
    if (!response.ok) {
      let message = `Request failed with HTTP ${response.status}.`;
      try {
        const body: unknown = await response.json();
        if (typeof body === "object" && body !== null && "error" in body && typeof body.error === "string") {
          message = body.error;
        }
      } catch {
        // Keep the HTTP status as the surfaced error when no JSON body is available.
      }
      throw new Error(message);
    }
    const result = await response.json() as T;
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
  const response = await fetch(`${apiBaseUrl}/creator/export`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ draft, format } satisfies CreatorExportRequest),
  });
  if (!response.ok) {
    let message = `Resume export failed with HTTP ${response.status}.`;
    try {
      const body: unknown = await response.json();
      if (typeof body === "object" && body !== null && "error" in body && typeof body.error === "string") message = body.error;
    } catch {
      // Use the HTTP status when the server does not return JSON.
    }
    throw new Error(message);
  }
  const blob = await response.blob();
  if (!blob.size) throw new Error("Resume export returned an empty file.");
  return blob;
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
  const response = await fetch(`${apiBaseUrl}/resumes/${encodeURIComponent(resumeId)}/file`, {
    headers: requestHeaders(),
  });
  if (!response.ok) throw new Error(`Resume download failed with HTTP ${response.status}.`);
  return response.blob();
}
