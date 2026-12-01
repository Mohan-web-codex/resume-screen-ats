import type { ParsedProfile, ParserTrap, ResumeRecord } from "../../../shared/types/resume.types.js";
import type { RoleDefinition } from "./roleCatalog.js";
import { canonicalizeSkill, normalizeSkillKey, normalizeSkillList } from "./skillTaxonomy.js";

export interface AtsScoreCategory {
  key: "parsabilityFormatting" | "sectionCompletenessContact" | "skillDensityIndexing" | "impactBulletQuality";
  label: string;
  weight: 30 | 20 | 25 | 25;
  score: number;
  weightedPoints: number;
}

export interface AtsScoreResult {
  overall: number;
  categories: AtsScoreCategory[];
}

export interface ShortlistResult {
  matchScore: number;
  hiringProbability: number;
  probabilityBand: "High" | "Moderate" | "Stretch" | "Low";
  probabilityDrivers: string[];
  matchingSkills: string[];
  missingSkills: string[];
  realtimeRequiredSkills: {
    core: string[];
    trendingInDemand: string[];
    niceToHave: string[];
  };
}

export interface ScoreOverrides {
  skills?: string[];
  bullets?: string[];
}

const actionVerb = /\b(?:built|designed|developed|implemented|created|led|improved|reduced|increased|optimized|automated|delivered|launched|scaled|maintained|analyzed|integrated|migrated|secured|tested|deployed|streamlined|managed|architected|transformed|established|engineered|drove|achieved)\b/iu;
const quantifiedImpact = /(?:\b\d+(?:,\d{3})*(?:\.\d+)?\s*(?:%|users?|customers?|clients?|requests?|transactions?|hours?|days?|weeks?|months?|years?|ms|seconds?|dollars?)\b|\$\s?\d|\b\d+(?:\.\d+)?%)/iu;

function normalizedSkills(values: string[]): string[] {
  return normalizeSkillList(values, true);
}

export function scoreImpactSignals(bullets: string[]): number {
  const meaningful = bullets.map((bullet) => bullet.trim()).filter((bullet) => bullet.length > 12);
  if (!meaningful.length) return 0;
  const actionRate = meaningful.filter((bullet) => actionVerb.test(bullet)).length / meaningful.length;
  const quantifiedRate = meaningful.filter((bullet) => quantifiedImpact.test(bullet)).length / meaningful.length;
  return Math.round(actionRate * 55 + quantifiedRate * 45);
}

function scoreExperienceSignals(resume: ResumeRecord): number {
  const hasExperience = resume.parsedProfile.experience.length > 0 ||
    /\b(?:work experience|experience|employment)\b/iu.test(resume.rawText);
  const hasProjects = resume.parsedProfile.projects.length > 0;
  return (hasExperience ? 70 : 0) + (hasProjects ? 30 : 0);
}

function completenessScore(profile: ParsedProfile, rawText: string, skills: string[]): number {
  const contactScore =
    (profile.contact.name ? 10 : 0) +
    (profile.contact.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(profile.contact.email) ? 15 : 0) +
    (profile.contact.phone && profile.contact.phone.replace(/\D/gu, "").length >= 10 ? 10 : 0) +
    (profile.contact.location || profile.contact.links.length ? 5 : 0);
  const hasExperience = profile.experience.length > 0 || /\b(?:work experience|experience|employment)\b/iu.test(rawText);
  return contactScore +
    (profile.summary.trim().length >= 30 ? 15 : profile.summary.trim().length ? 8 : 0) +
    (skills.length ? 15 : 0) +
    (hasExperience ? 20 : 0) +
    (profile.education.length || /\beducation\b/iu.test(rawText) ? 10 : 0);
}

function formattingScore(traps: ParserTrap[], rawText: string): number {
  if (rawText.trim().length < 20) return 20;
  const penalties = traps.reduce((total, trap) => total + (
    trap.severity === "high" ? 25 : trap.severity === "medium" ? 12 : 4
  ), 0);
  return Math.max(0, 100 - penalties);
}

export function calculateAtsScore(resume: ResumeRecord, overrides: ScoreOverrides = {}): AtsScoreResult {
  const skills = normalizedSkills(overrides.skills ?? resume.parsedProfile.skills);
  const bullets = overrides.bullets ?? [
    ...resume.parsedProfile.experience.flatMap((entry) => entry.bullets),
    ...resume.parsedProfile.projects.flatMap((project) => project.bullets),
  ];
  const indexedSkills = normalizedSkills(resume.parsedProfile.skills);
  const densityScore = Math.min(100, skills.length * 12);
  const indexingCoverage = skills.length
    ? Math.round((skills.filter((skill) => indexedSkills.some((indexed) => normalizeSkillKey(indexed) === normalizeSkillKey(skill))).length / skills.length) * 100)
    : 0;
  const skillIndexScore = Math.round(densityScore * 0.7 + indexingCoverage * 0.3);
  const values = [
    { key: "parsabilityFormatting" as const, label: "Parsability & Formatting Health", weight: 30 as const, score: formattingScore(resume.parserTraps, resume.rawText) },
    { key: "sectionCompletenessContact" as const, label: "Section Completeness & Contact Validity", weight: 20 as const, score: completenessScore(resume.parsedProfile, resume.rawText, skills) },
    { key: "skillDensityIndexing" as const, label: "Canonical Skill Density & Indexing Coverage", weight: 25 as const, score: skillIndexScore },
    { key: "impactBulletQuality" as const, label: "Quantified Impact & Action-Verb Bullet Quality", weight: 25 as const, score: scoreImpactSignals(bullets) },
  ];
  const categories = values.map((value) => ({
    ...value,
    score: Math.max(0, Math.min(100, value.score)),
    weightedPoints: Number((value.score * value.weight / 100).toFixed(2)),
  }));
  return {
    overall: Math.round(categories.reduce((total, category) => total + category.weightedPoints, 0)),
    categories,
  };
}

function matchRequiredSkills(candidateSkills: string[], requiredSkills: string[]): string[] {
  const candidateKeys = new Set(candidateSkills.map((skill) => normalizeSkillKey(canonicalizeSkill(skill, true) ?? skill)));
  return requiredSkills.filter((skill) => candidateKeys.has(normalizeSkillKey(canonicalizeSkill(skill, true) ?? skill)));
}

export function calculateShortlistProbability(
  resume: ResumeRecord,
  role: RoleDefinition,
  overrides: ScoreOverrides = {},
): ShortlistResult {
  const skills = normalizedSkills(overrides.skills ?? resume.parsedProfile.skills);
  const bullets = overrides.bullets ?? [
    ...resume.parsedProfile.experience.flatMap((entry) => entry.bullets),
    ...resume.parsedProfile.projects.flatMap((project) => project.bullets),
  ];
  const coreMatches = matchRequiredSkills(skills, role.coreSkills);
  const additionalSkills = [...role.trendingInDemand, ...role.niceToHave];
  const additionalMatches = matchRequiredSkills(skills, additionalSkills);
  const coreScore = role.coreSkills.length ? coreMatches.length / role.coreSkills.length * 100 : 0;
  const additionalScore = additionalSkills.length ? additionalMatches.length / additionalSkills.length * 100 : 0;
  const atsScore = calculateAtsScore(resume, overrides).overall;
  const impactScore = Math.round(scoreImpactSignals(bullets) * 0.75 + scoreExperienceSignals(resume) * 0.25);
  const hiringProbability = Math.min(95, Math.round(
    coreScore * 0.45 +
    additionalScore * 0.15 +
    atsScore * 0.2 +
    impactScore * 0.2,
  ));
  const matchScore = Math.round(coreScore * 0.75 + additionalScore * 0.25);
  const probabilityBand: ShortlistResult["probabilityBand"] = hiringProbability >= 70
    ? "High"
    : hiringProbability >= 50
      ? "Moderate"
      : hiringProbability >= 30
        ? "Stretch"
        : "Low";
  const missingCore = role.coreSkills.filter((skill) => !coreMatches.includes(skill));
  const probabilityDrivers = [
    `${coreMatches.length}/${role.coreSkills.length} core skills match${missingCore.length ? `; prioritize ${missingCore.slice(0, 2).join(", ")}` : "; core coverage is strong"}.`,
    `${additionalMatches.length}/${additionalSkills.length} trending and nice-to-have skills match.`,
    `ATS score ${atsScore}/100; quantified impact and experience evidence ${impactScore}/100.`,
  ];
  return {
    matchScore,
    hiringProbability,
    probabilityBand,
    probabilityDrivers,
    matchingSkills: [...coreMatches, ...additionalMatches],
    missingSkills: [...missingCore, ...role.trendingInDemand.filter((skill) => !additionalMatches.includes(skill)), ...role.niceToHave.filter((skill) => !additionalMatches.includes(skill))],
    realtimeRequiredSkills: {
      core: role.coreSkills,
      trendingInDemand: role.trendingInDemand,
      niceToHave: role.niceToHave,
    },
  };
}

export function resumeBullets(profile: ParsedProfile): string[] {
  return [
    ...profile.experience.flatMap((entry) => entry.bullets),
    ...profile.projects.flatMap((project) => project.bullets),
  ];
}
