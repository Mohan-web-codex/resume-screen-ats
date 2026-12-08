import type { UserCareerProfile } from "@resume-screening/shared/types";

export const PICK_RESUME_EVENT = "resumescreen:pick-resume";
export const OPEN_ANALYZE_MODAL_EVENT = "resumescreen:open-analyze-modal";

export function resolveActiveResumeId(profile: UserCareerProfile | null, ownedResumeIds: string[]): string | null {
  return profile?.linkedResumeId || ownedResumeIds[0] || null;
}

export function triggerAnalyzeModal(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(OPEN_ANALYZE_MODAL_EVENT));
  }
}
