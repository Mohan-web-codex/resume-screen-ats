export type WorkingStatusType =
  | "student_fresher"
  | "employed_fulltime"
  | "employed_parttime"
  | "internship"
  | "freelance"
  | "actively_looking"
  | "career_break";

export type WorkModeType = "On-site" | "Hybrid" | "Remote" | "Open to All";

export interface UserCareerProfile {
  id: string;
  personal: {
    fullName: string;
    headline: string;
    dateOfBirth: string;
    age?: number | null;
    gender: string;
    email: string;
    phone: string;
    location: string;
    nationality: string;
    workAuthorization: string;
    languages: string[];
    portfolioUrl: string;
    photoUrl?: string;
  };
  workingStatus: {
    status: WorkingStatusType | "";
    currentRole: string;
    currentOrganization: string;
    totalExperienceYears: number | null;
    noticePeriod: string;
    workMode: WorkModeType | "";
    targetDreamRole: string;
    expectedCompensation: string;
  };
  summary: string;
  skills: string[];
  experience: {
    id: string;
    role: string;
    organization: string;
    location: string;
    startDate: string;
    endDate: string;
    current: boolean;
    bullets: string[];
  }[];
  projects: {
    id: string;
    name: string;
    role: string;
    techStack: string[];
    link: string;
    bullets: string[];
  }[];
  education: {
    id: string;
    degree: string;
    institution: string;
    location: string;
    startDate: string;
    endDate: string;
    score: string;
    coursework: string[];
  }[];
  certifications: {
    id: string;
    name: string;
    issuer: string;
    date: string;
    credentialId: string;
  }[];
  achievements: {
    id: string;
    title: string;
    organizer: string;
    date: string;
    category: "hackathon" | "award" | "publication" | "milestone" | "other";
    description: string;
  }[];
  linkedResumeId: string | null;
  updatedAt: string;
}

export interface MissingProfileField {
  key: string;
  group: "personal" | "working_status" | "background";
  label: string;
  prompt: string;
  inputType: "text" | "date" | "select" | "multiselect" | "number" | "textarea";
  options?: string[];
  requiredForAccuracy: boolean;
}

export interface ProfileEvaluationResult {
  profile: UserCareerProfile;
  extractedFields: string[];
  missingFields: MissingProfileField[];
  completenessPercent: number;
  executionMode: "ai" | "heuristic";
}
