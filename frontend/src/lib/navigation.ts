import type { UserCareerProfile } from "@resume-screening/shared/types";

export const PICK_RESUME_EVENT = "resumescreen:pick-resume";

export function resolveActiveResumeId(profile: UserCareerProfile | null, ownedResumeIds: string[]): string | null {
  return profile?.linkedResumeId || ownedResumeIds[0] || null;
}
