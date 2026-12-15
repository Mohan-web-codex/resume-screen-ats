import { z } from "zod";
import { insertModuleRecord, listModuleRecords, newId } from "../../config/db.js";
import { generateJson } from "../../config/llm.js";
import { getResumeOrThrow } from "../resumes/resumes.service.js";
import { requiredSkillsForCustomRole, resolveRole } from "../../utils/roleCatalog.js";

export const skillProjectRequestSchema = z.object({
  targetRole: z.string().trim().min(2).max(120).optional(),
  missingSkills: z.array(z.string().trim().min(1).max(80)).max(30).optional(),
});
const projectDraftSchema = z.array(z.object({
  title: z.string().min(4),
  objective: z.string().min(12),
  skills: z.array(z.string()).min(1),
  durationDays: z.number().int().min(3).max(7),
  architectureOverview: z.string().min(12),
  dailyMilestones: z.array(z.object({ day: z.number().int().min(1).max(7), milestone: z.string() })).min(3),
  deliverables: z.array(z.string()).min(1),
  draftBullet: z.string().min(12),
})).min(2).max(3);
export const skillProjectsResponseSchema = z.object({
  projects: z.array(z.object({
    id: z.string(), resumeId: z.string(), title: z.string(), objective: z.string(), targetRole: z.string(),
    skills: z.array(z.string()), durationDays: z.number().int().min(3).max(7), architectureOverview: z.string(),
    dailyMilestones: z.array(z.object({ day: z.number(), milestone: z.string() })), deliverables: z.array(z.string()),
    draftBullet: z.string(), createdAt: z.string(),
  })),
  executionMode: z.enum(["ai", "heuristic"]),
});

export async function generateSkillProjects(resumeId: string, input: z.infer<typeof skillProjectRequestSchema>) {
  const resume = await getResumeOrThrow(resumeId);
  const requestedRole = input.targetRole ?? resume.selectedDreamJob ?? "Full-Stack Developer";
  const targetRole = resolveRole(requestedRole)?.title ?? requestedRole;
  const role = resolveRole(targetRole) ?? requiredSkillsForCustomRole(targetRole);
  const previousAnalyses = await listModuleRecords("role_analyses", resumeId);
  const savedGap = previousAnalyses.find((analysis) => analysis.targetRole === targetRole);
  const savedSkillsSchema = z.object({
    missingCoreSkills: z.array(z.string()),
    missingTrendingSkills: z.array(z.string()).default([]),
    missingNiceToHave: z.array(z.string()),
  });
  const savedSkills = savedGap ? savedSkillsSchema.safeParse(savedGap.result) : null;
  const missingSkills = input.missingSkills ?? (savedSkills?.success
    ? [...savedSkills.data.missingCoreSkills, ...savedSkills.data.missingTrendingSkills, ...savedSkills.data.missingNiceToHave]
    : role.coreSkills.filter((skill) => !resume.parsedProfile.skills.some((candidate) => candidate.toLowerCase() === skill.toLowerCase())));
  const existingSkills = resume.parsedProfile.skills;
  const result = await generateJson(
    `Create 2 or 3 practical resume proof-of-skill projects taking 3 to 7 days. Target role: ${targetRole}. Existing skills: ${existingSkills.join(", ")}. Missing skills to demonstrate: ${missingSkills.join(", ")}. Each project must combine at least one existing skill and one missing skill when available. Return objects with title, objective, skills, durationDays, architectureOverview, dailyMilestones (day,milestone), deliverables, draftBullet. Do not invent achieved metrics; use editable bracket placeholders in draftBullet if needed.`,
    projectDraftSchema,
    () => {
      const gaps = missingSkills.length ? missingSkills : ["system design", "testing", "documentation"];
      return gaps.slice(0, 3).map((skill, index) => ({
        title: `${skill} ${["Integration", "Capstone", "Case Study"][index]}`,
        objective: `Demonstrate practical ${skill} capability for a ${targetRole} role.`,
        skills: Array.from(new Set([...existingSkills.slice(0, 1), skill])),
        durationDays: 5,
        architectureOverview: "Build a small, testable application with a clearly separated interface, service layer, and persistent data model.",
        dailyMilestones: [
          { day: 1, milestone: "Define scope, user flow, and acceptance criteria." },
          { day: 2, milestone: `Implement the core ${skill} functionality.` },
          { day: 3, milestone: "Add automated checks and handle common edge cases." },
          { day: 4, milestone: "Document architecture and validate the user flow." },
          { day: 5, milestone: "Polish the demo and publish a concise project write-up." },
        ],
        deliverables: ["Working demo", "Source repository with tests", "Architecture and setup README"],
        draftBullet: `Built a ${targetRole} proof-of-skill project demonstrating ${skill}${existingSkills[0] ? ` alongside ${existingSkills[0]}` : ""}; [add users, performance, or delivery impact].`,
      }));
    },
  );
  const drafts = result.data;
  const fixSpacing = (text: string) =>
    text
      .replace(/\b(demonstrating|implementing|building|using|with|for|and|alongside|evidence)([A-Za-z])/gu, (full, word: string, next: string) => {
        if (full.toLowerCase().startsWith("evidence") && /^[a-z]/u.test(next) && !["s", "d"].includes(next)) {
          return `${word} ${next}`;
        }
        if (/^[A-Z]/u.test(next)) return `${word} ${next}`;
        return full;
      })
      .replace(/([a-z])([A-Z][a-z]{2,})/gu, "$1 $2")
      .replace(/\s{2,}/gu, " ")
      .trim();

  const now = new Date().toISOString();
  const projects = drafts.map((draft) => ({
    id: newId(),
    resumeId,
    ...draft,
    objective: fixSpacing(draft.objective),
    draftBullet: fixSpacing(draft.draftBullet),
    targetRole,
    createdAt: now,
  }));
  for (const project of projects) {
    await insertModuleRecord("skill_projects", { ...project });
  }
  return skillProjectsResponseSchema.parse({ projects, executionMode: result.executionMode });
}

export async function listSkillProjects(resumeId: string) {
  await getResumeOrThrow(resumeId);
  const records = await listModuleRecords("skill_projects", resumeId);
  const projects = records.map((record) => ({
    ...record,
    durationDays: Number(record.durationDays),
    skills: record.skills as string[],
    dailyMilestones: record.dailyMilestones as { day: number; milestone: string }[],
    deliverables: record.deliverables as string[],
  }));
  return skillProjectsResponseSchema.parse({ projects, executionMode: "heuristic" });
}
