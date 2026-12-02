import { z } from "zod";
import { calculateAtsScore } from "../../utils/atsScoring.js";
import { getResumeOrThrow } from "../resumes/resumes.service.js";

export const xrayResponseSchema = z.object({
  resumeId: z.string(),
  atsParsabilityScore: z.number().min(0).max(100),
  scoreBreakdown: z.object({
    overall: z.number().min(0).max(100),
    categories: z.array(z.object({
      key: z.enum(["parsabilityFormatting", "sectionCompletenessContact", "skillDensityIndexing", "impactBulletQuality"]),
      label: z.string(),
      weight: z.union([z.literal(30), z.literal(20), z.literal(25)]),
      score: z.number().min(0).max(100),
      weightedPoints: z.number(),
    })).length(4),
  }),
  rawText: z.string(),
  parsedProfile: z.object({
    contact: z.object({ name: z.string().nullable(), email: z.string().nullable(), phone: z.string().nullable(), location: z.string().nullable(), links: z.array(z.string()) }),
    summary: z.string(), skills: z.array(z.string()),
    experience: z.array(z.object({ title: z.string(), organization: z.string(), dates: z.string(), bullets: z.array(z.string()) })),
    projects: z.array(z.object({ name: z.string(), bullets: z.array(z.string()) })),
    education: z.array(z.object({ institution: z.string(), qualification: z.string(), dates: z.string() })),
  }),
  layoutSummary: z.object({ pageCount: z.number(), blockCount: z.number(), averageBlocksPerPage: z.number() }),
  parserTraps: z.array(z.object({
    severity: z.enum(["low", "medium", "high"]),
    type: z.enum(["scanned_page", "low_text", "column_collision", "header_footer", "icon_character", "table_layout", "embedded_image", "image_only_resume"]),
    page: z.number(), snippet: z.string(), fixAdvice: z.string(),
  })),
  executionMode: z.enum(["ai", "heuristic"]),
});

export async function getParserXray(resumeId: string) {
  const resume = await getResumeOrThrow(resumeId);
  const blockCount = resume.extractedPages.reduce((count, page) => count + page.blocks.length, 0);
  const scoreBreakdown = calculateAtsScore(resume);
  return xrayResponseSchema.parse({
    resumeId,
    atsParsabilityScore: scoreBreakdown.overall,
    scoreBreakdown,
    rawText: resume.rawText,
    parsedProfile: resume.parsedProfile,
    layoutSummary: {
      pageCount: resume.pageCount,
      blockCount,
      averageBlocksPerPage: Number((blockCount / Math.max(1, resume.pageCount)).toFixed(1)),
    },
    parserTraps: resume.parserTraps,
    executionMode: "heuristic",
  });
}
