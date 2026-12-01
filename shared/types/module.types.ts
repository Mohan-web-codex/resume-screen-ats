import type { ParserTrap, ParsedProfile, ResumeRecord } from "./resume.types.js";
import type { AtsScoreBreakdown } from "./ats.types.js";

export interface ExecutionModeResponse {
  executionMode: "ai" | "heuristic";
}

export interface ParserXrayResponse extends ExecutionModeResponse {
  resumeId: string;
  atsParsabilityScore: number;
  scoreBreakdown: AtsScoreBreakdown;
  rawText: string;
  parsedProfile: ParsedProfile;
  layoutSummary: { pageCount: number; blockCount: number; averageBlocksPerPage: number };
  parserTraps: ParserTrap[];
}

export interface RealtimeRequiredSkills {
  core: string[];
  trendingInDemand: string[];
  niceToHave: string[];
}

export type ProbabilityBand = "High" | "Moderate" | "Stretch" | "Low";

export interface RoleMatchItem {
  roleTitle: string;
  matchScore: number;
  hiringProbability: number;
  probabilityBand: ProbabilityBand;
  probabilityDrivers: string[];
  matchingSkills: string[];
  missingSkills: string[];
  realtimeRequiredSkills: RealtimeRequiredSkills;
  rationale: string;
}

export interface RoleMatchResponse extends ExecutionModeResponse {
  roles: RoleMatchItem[];
}

export interface RoleSuggestionResponse {
  suggestions: { title: string; aliases: string[]; matchScore: number }[];
}

export interface DreamJobRequest {
  targetRole: string;
  jobDescription?: string;
}

export interface DreamJobResponse extends ExecutionModeResponse {
  targetRole: string;
  matchScore: number;
  hiringProbability: number;
  probabilityBand: ProbabilityBand;
  probabilityDrivers: string[];
  realtimeRequiredSkills: RealtimeRequiredSkills;
  matchedSkills: string[];
  missingCoreSkills: string[];
  missingTrendingSkills: string[];
  missingNiceToHave: string[];
  readinessScore: number;
  upgradeSteps: string[];
}

export interface SimulateAtsScoreRequest {
  skills?: string[];
  bullets?: string[];
  targetRole?: string;
}

export interface SimulateAtsScoreResponse extends ExecutionModeResponse {
  targetRole: string;
  score: number;
  scoreBreakdown: AtsScoreBreakdown;
  matchScore: number;
  hiringProbability: number;
  probabilityBand: ProbabilityBand;
  probabilityDrivers: string[];
  realtimeRequiredSkills: RealtimeRequiredSkills;
  projectedSkills: string[];
}

export interface SkillProjectRequest {
  targetRole?: string;
  missingSkills?: string[];
}

export interface SkillProject {
  id: string;
  resumeId: string;
  title: string;
  objective: string;
  targetRole: string;
  skills: string[];
  durationDays: number;
  architectureOverview: string;
  dailyMilestones: { day: number; milestone: string }[];
  deliverables: string[];
  draftBullet: string;
  createdAt: string;
}

export interface SkillProjectsResponse extends ExecutionModeResponse {
  projects: SkillProject[];
}

export interface BulletRewriteRequest {
  jobDescription: string;
  bullets?: string[];
}

export interface BulletRewriteItem {
  originalBullet: string;
  rewrittenBullet: string;
  placeholders: string[];
  alignmentRationale: string;
}

export interface BulletRewriteResponse extends ExecutionModeResponse {
  rewrites: BulletRewriteItem[];
}

export interface RecruiterScanResponse extends ExecutionModeResponse {
  resumeId: string;
  topThirdAnchorScore: number;
  fPatternScannabilityScore: number;
  quantifiedMetricRatio: number;
  denseParagraphs: { page: number; text: string; wordCount: number; lineCount: number }[];
  spotlightZones: { page: number; label: string; type: "anchor" | "dense_warning" }[];
}

export interface StressInterviewQuestion {
  questionId: string;
  claim: string;
  question: string;
  difficulty: "moderate" | "challenging" | "deep_dive";
}

export interface StressInterviewStartResponse extends ExecutionModeResponse {
  sessionId: string;
  questions: StressInterviewQuestion[];
}

export interface StressInterviewEvaluateRequest {
  sessionId: string;
  answers: { questionId: string; answer: string }[];
}

export interface StressInterviewEvaluation extends ExecutionModeResponse {
  sessionId: string;
  evaluations: {
    questionId: string;
    claim: string;
    technicalDepthScore: number;
    defensibility: "defensible" | "needs_depth" | "red_flag";
    feedback: string;
  }[];
  claimsToRevise: string[];
}

export type ResumeResponse = ResumeRecord;
