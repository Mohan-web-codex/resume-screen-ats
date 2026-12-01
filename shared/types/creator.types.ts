export interface ResumeDraft {
  personal: {
    fullName: string;
    headline: string;
    email: string;
    phone: string;
    location: string;
    portfolioUrl: string;
  };
  summary: string;
  skills: { category: string; items: string[] }[];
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
  activities: {
    id: string;
    role: string;
    organization: string;
    dates: string;
    description: string;
  }[];
}

export interface ScanAutofillResponse {
  extractedText: string;
  suggestedPatch: Partial<ResumeDraft>;
  detectedSection: string;
  executionMode: "ai" | "heuristic";
}

export interface CreatorExportRequest {
  draft: ResumeDraft;
  format: "pdf" | "docx";
}

export interface CreatorSaveResponse {
  resume: import("./resume.types.js").ResumeRecord;
  executionMode: "ai" | "heuristic";
}
