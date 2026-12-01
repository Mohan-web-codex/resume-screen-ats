export interface RoleMatchResult {
  roleTitle: string;
  matchScore: number;
  matchedSkills: string[];
  missingSkills: string[];
}

export interface DreamJobSkillGap {
  skill: string;
  importance: "low" | "medium" | "high";
  evidenceFound: boolean;
}

export interface MicroProjectSpec {
  title: string;
  objective: string;
  skills: string[];
  durationDays: number;
  deliverables: string[];
}
