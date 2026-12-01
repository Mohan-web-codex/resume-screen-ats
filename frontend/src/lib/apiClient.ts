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
} from "@resume-screening/shared/types";

export interface HealthResponse {
  status: "ok";
  timestamp: string;
  databaseMode?: "local" | "supabase";
  executionMode?: "ai" | "heuristic";
}

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5000/api";

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${apiBaseUrl}${path}`, init);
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
  return response.json() as Promise<T>;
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
  return requestJson("/resumes/upload", { method: "POST", body: form });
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
  return requestJson("/creator/save-and-analyze", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ draft }),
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
