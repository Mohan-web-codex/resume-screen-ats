export interface SavedIntelligenceReport {
  id: string;
  resumeId: string;
  fileName: string;
  targetRole: string;
  overallScore: number;
  atsScore: number;
  matchScore: number;
  matchedSkillsCount: number;
  totalRequiredSkills: number;
  estimatedTime: string;
  savedAt: string;
}

const STORAGE_KEY = "resumescreen-saved-reports-v1";
const CHANGE_EVENT = "resumescreen-reports-change";

export function readSavedReports(): SavedIntelligenceReport[] {
  if (typeof window === "undefined") return [];
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    if (!Array.isArray(raw)) return [];
    return raw.filter(
      (item): item is SavedIntelligenceReport =>
        typeof item === "object" &&
        item !== null &&
        typeof (item as SavedIntelligenceReport).resumeId === "string" &&
        typeof (item as SavedIntelligenceReport).fileName === "string",
    );
  } catch {
    return [];
  }
}

export function saveReportSnapshot(report: SavedIntelligenceReport): SavedIntelligenceReport[] {
  const existing = readSavedReports();
  const next = [
    report,
    ...existing.filter((item) => item.resumeId !== report.resumeId),
  ].slice(0, 20);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  window.dispatchEvent(new Event(CHANGE_EVENT));
  return next;
}

export const REPORTS_CHANGE_EVENT = CHANGE_EVENT;
