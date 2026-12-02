import type { UserCareerProfile } from "@resume-screening/shared/types";

export function profileCompleteness(profile: UserCareerProfile): number {
  const values: unknown[] = [
    profile.personal.fullName,
    profile.personal.headline,
    profile.personal.dateOfBirth,
    profile.personal.email,
    profile.personal.phone,
    profile.personal.location,
    profile.personal.nationality,
    profile.personal.workAuthorization,
    profile.personal.languages.length,
    profile.personal.portfolioUrl,
    profile.workingStatus.status,
    profile.workingStatus.currentRole,
    profile.workingStatus.currentOrganization,
    profile.workingStatus.totalExperienceYears,
    profile.workingStatus.noticePeriod,
    profile.workingStatus.workMode,
    profile.workingStatus.targetDreamRole,
    profile.workingStatus.expectedCompensation,
    profile.summary,
    profile.skills.length,
    profile.experience.length,
    profile.projects.length,
    profile.education.length,
    profile.certifications.length,
    profile.achievements.length,
  ];
  return Math.round(values.filter((value) => value !== null && value !== "" && value !== 0).length / values.length * 100);
}
