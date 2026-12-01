import { z } from "zod";
import { insertModuleRecord, newId, updateResume } from "../../config/db.js";
import { generateJson } from "../../config/llm.js";
import { calculateShortlistProbability } from "../../utils/atsScoring.js";
import { requiredSkillsForCustomRole, resolveRole, roleCatalog, searchRoles, type RoleDefinition } from "../../utils/roleCatalog.js";
import { extractCanonicalSkills, normalizeSkillKey } from "../../utils/skillTaxonomy.js";
import { getResumeOrThrow } from "../resumes/resumes.service.js";

const requiredSkillsSchema = z.object({
  core: z.array(z.string()),
  trendingInDemand: z.array(z.string()),
  niceToHave: z.array(z.string()),
});
const roleResultSchema = z.object({
  roleTitle: z.string(),
  matchScore: z.number().min(0).max(100),
  hiringProbability: z.number().min(0).max(95),
  probabilityBand: z.enum(["High", "Moderate", "Stretch", "Low"]),
  probabilityDrivers: z.array(z.string()).length(3),
  matchingSkills: z.array(z.string()),
  missingSkills: z.array(z.string()),
  realtimeRequiredSkills: requiredSkillsSchema,
  rationale: z.string(),
});
const roleListSchema = z.object({ roles: z.array(roleResultSchema).max(5) });
export const matchResponseSchema = roleListSchema.extend({ executionMode: z.enum(["ai", "heuristic"]) });
export const roleSuggestRequestSchema = z.object({ q: z.string().trim().min(1).max(100) });
export const roleSuggestResponseSchema = z.object({
  suggestions: z.array(z.object({ title: z.string(), aliases: z.array(z.string()), matchScore: z.number().min(0).max(100) })).max(8),
});
export const dreamJobRequestSchema = z.object({
  targetRole: z.string().trim().min(2).max(120),
  jobDescription: z.string().trim().max(12000).optional(),
});
export const dreamJobResponseSchema = z.object({
  targetRole: z.string(),
  matchScore: z.number().min(0).max(100),
  hiringProbability: z.number().min(0).max(95),
  probabilityBand: z.enum(["High", "Moderate", "Stretch", "Low"]),
  probabilityDrivers: z.array(z.string()).length(3),
  realtimeRequiredSkills: requiredSkillsSchema,
  matchedSkills: z.array(z.string()),
  missingCoreSkills: z.array(z.string()),
  missingTrendingSkills: z.array(z.string()),
  missingNiceToHave: z.array(z.string()),
  readinessScore: z.number().min(0).max(100),
  upgradeSteps: z.array(z.string()),
  executionMode: z.enum(["ai", "heuristic"]),
});
export type DreamJobInput = z.infer<typeof dreamJobRequestSchema>;

const customRequirementsSchema = z.object({
  core: z.array(z.string()).min(1).max(15),
  trendingInDemand: z.array(z.string()).max(12),
  niceToHave: z.array(z.string()).max(15),
});

function uniqueSkills(skills: string[]): string[] {
  return Array.from(new Map(skills.map((skill) => [normalizeSkillKey(skill), skill])).values());
}

function requirementsWithJobDescription(role: RoleDefinition, jobDescription: string): RoleDefinition {
  const jdSkills = extractCanonicalSkills(jobDescription);
  return {
    ...role,
    coreSkills: uniqueSkills([...role.coreSkills, ...jdSkills.filter((skill) =>
      !role.trendingInDemand.some((known) => normalizeSkillKey(known) === normalizeSkillKey(skill)) &&
      !role.niceToHave.some((known) => normalizeSkillKey(known) === normalizeSkillKey(skill)),
    )]).slice(0, 15),
  };
}

async function customRequirements(targetRole: string, jobDescription = ""): Promise<{ role: RoleDefinition; executionMode: "ai" | "heuristic" }> {
  const heuristic = requiredSkillsForCustomRole(targetRole, jobDescription);
  const result = await generateJson(
    `Infer practical skills required for this niche job title using the supplied job description. Return at least one core skill and categorize other skills as trendingInDemand and niceToHave. Do not return the title itself as a skill unless it is a recognized technology. Job title: ${targetRole}. Job description: ${jobDescription || "(not supplied)"}`,
    customRequirementsSchema,
    () => ({
      core: heuristic.coreSkills,
      trendingInDemand: heuristic.trendingInDemand,
      niceToHave: heuristic.niceToHave,
    }),
  );
  return {
    role: {
      title: targetRole,
      aliases: [],
      coreSkills: result.data.core,
      trendingInDemand: result.data.trendingInDemand,
      niceToHave: result.data.niceToHave,
    },
    executionMode: result.executionMode,
  };
}

export async function matchRoles(resumeId: string) {
  const resume = await getResumeOrThrow(resumeId);
  const roles = roleCatalog.map((role) => {
    const probability = calculateShortlistProbability(resume, role);
    return {
      roleTitle: role.title,
      ...probability,
      rationale: `${probability.matchingSkills.length} required and in-demand skills match; estimated shortlist probability is ${probability.hiringProbability}%.`,
    };
  }).sort((a, b) => b.matchScore - a.matchScore || b.hiringProbability - a.hiringProbability).slice(0, 5);
  const result = matchResponseSchema.parse({ roles, executionMode: "heuristic" });
  await insertModuleRecord("role_analyses", {
    id: newId(), resumeId, targetRole: "role-match", result, createdAt: new Date().toISOString(),
  });
  return result;
}

export function suggestRoles(query: string) {
  const suggestions = searchRoles(query, 8).map(({ role, score }) => ({
    title: role.title,
    aliases: role.aliases,
    matchScore: Math.round(score * 100),
  }));
  return roleSuggestResponseSchema.parse({ suggestions });
}

export async function analyzeDreamJob(resumeId: string, input: DreamJobInput) {
  const resume = await getResumeOrThrow(resumeId);
  const catalogRole = resolveRole(input.targetRole);
  const targetRole = catalogRole?.title ?? input.targetRole.trim();
  const customRole = catalogRole ? null : await customRequirements(targetRole, input.jobDescription ?? "");
  const role = catalogRole
    ? requirementsWithJobDescription(catalogRole, input.jobDescription ?? "")
    : customRole!.role;
  const probability = calculateShortlistProbability(resume, role);
  const missingCoreSkills = role.coreSkills.filter((skill) => !probability.matchingSkills.includes(skill));
  const missingTrendingSkills = role.trendingInDemand.filter((skill) => !probability.matchingSkills.includes(skill));
  const missingNiceToHave = role.niceToHave.filter((skill) => !probability.matchingSkills.includes(skill));
  const result = dreamJobResponseSchema.parse({
    targetRole,
    ...probability,
    matchedSkills: probability.matchingSkills,
    missingCoreSkills,
    missingTrendingSkills,
    missingNiceToHave,
    readinessScore: probability.matchScore,
    upgradeSteps: [...missingCoreSkills, ...missingTrendingSkills, ...missingNiceToHave].slice(0, 8)
      .map((skill) => `Build and document a concrete work sample using ${skill}.`),
    executionMode: customRole?.executionMode ?? "heuristic",
  });
  await updateResume(resumeId, { selectedDreamJob: targetRole });
  await insertModuleRecord("role_analyses", {
    id: newId(), resumeId, targetRole, result, createdAt: new Date().toISOString(),
  });
  return result;
}
