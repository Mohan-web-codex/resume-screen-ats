import { z } from "zod";
import { MAX_DOCUMENT_UPLOAD_BYTES, MAX_DOCUMENT_UPLOAD_LABEL } from "../../../../shared/uploadLimits.js";
import { deleteResume, getResume, listResumes, newId, readResumeFile, saveResume } from "../../config/db.js";
import { generateJson } from "../../config/llm.js";
import type { ResumeRecord, ResumeSummary } from "../../../../shared/types/resume.types.js";
import { calculateAtsScore, calculateShortlistProbability } from "../../utils/atsScoring.js";
import { HttpError } from "../../utils/http.js";
import { parseResumeProfile } from "../../utils/profileParser.js";
import { extractDocument } from "../../utils/documentExtractor.js";
import { assertValidResumeDocument } from "../../utils/resumeVerifier.js";
import { requiredSkillsForCustomRole, resolveRole, roleCatalog } from "../../utils/roleCatalog.js";
import { normalizeSkillList } from "../../utils/skillTaxonomy.js";

const parsedProfileSchema = z.object({
  contact: z.object({
    name: z.string().nullable(), email: z.string().nullable(), phone: z.string().nullable(),
    location: z.string().nullable(), links: z.array(z.string()),
  }),
  summary: z.string(), skills: z.array(z.string()),
  experience: z.array(z.object({ title: z.string(), organization: z.string(), dates: z.string(), bullets: z.array(z.string()) })),
  projects: z.array(z.object({ name: z.string(), bullets: z.array(z.string()) })),
  education: z.array(z.object({ institution: z.string(), qualification: z.string(), dates: z.string() })),
});

export const uploadResponseSchema = z.object({
  resume: z.object({
    id: z.string().uuid(),
    fileName: z.string(),
    fileType: z.enum(["application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "image/png", "image/jpeg", "image/webp"]),
    fileSize: z.number().int().positive(),
    pageCount: z.number().int().positive(),
    storagePath: z.string(),
    rawText: z.string(),
    extractedPages: z.array(z.object({
      page: z.number().int(),
      text: z.string(),
      blocks: z.array(z.object({
        id: z.string(), page: z.number(), text: z.string(), x: z.number(), y: z.number(), width: z.number(),
        height: z.number(), fontSize: z.number(), fontName: z.string(), pageWidth: z.number(), pageHeight: z.number(),
      })),
      pageWidth: z.number(),
      pageHeight: z.number(),
    })),
    parserTraps: z.array(z.object({
      severity: z.enum(["low", "medium", "high"]),
      type: z.enum(["scanned_page", "low_text", "column_collision", "header_footer", "icon_character", "table_layout", "embedded_image", "image_only_resume"]),
      page: z.number().int(), snippet: z.string(), fixAdvice: z.string(),
    })),
    parsedProfile: z.object({
      contact: z.object({
        name: z.string().nullable(), email: z.string().nullable(), phone: z.string().nullable(),
        location: z.string().nullable(), links: z.array(z.string()),
      }),
      summary: z.string(), skills: z.array(z.string()),
      experience: z.array(z.object({ title: z.string(), organization: z.string(), dates: z.string(), bullets: z.array(z.string()) })),
      projects: z.array(z.object({ name: z.string(), bullets: z.array(z.string()) })),
      education: z.array(z.object({ institution: z.string(), qualification: z.string(), dates: z.string() })),
    }),
    selectedDreamJob: z.string().nullable(),
    createdAt: z.string(),
    updatedAt: z.string(),
  }),
  executionMode: z.enum(["ai", "heuristic"]),
});

export const resumeSummarySchema = z.object({
  id: z.string(), fileName: z.string(), fileType: z.string(), fileSize: z.number(), pageCount: z.number(),
  selectedDreamJob: z.string().nullable(), createdAt: z.string(), updatedAt: z.string(),
});
export const resumeListResponseSchema = z.array(resumeSummarySchema);
export const deleteResponseSchema = z.object({ deleted: z.literal(true) });
export const simulateScoreRequestSchema = z.object({
  skills: z.array(z.string().trim().min(1).max(80)).max(100).optional(),
  bullets: z.array(z.string().trim().min(1).max(2000)).max(50).optional(),
  targetRole: z.string().trim().min(2).max(120).optional(),
});
const scoreBreakdownSchema = z.object({
  overall: z.number().min(0).max(100),
  categories: z.array(z.object({
    key: z.enum(["parsabilityFormatting", "sectionCompletenessContact", "skillDensityIndexing", "impactBulletQuality"]),
    label: z.string(),
    weight: z.union([z.literal(30), z.literal(20), z.literal(25)]),
    score: z.number().min(0).max(100),
    weightedPoints: z.number(),
  })).length(4),
});
export const simulateScoreResponseSchema = z.object({
  targetRole: z.string(),
  score: z.number().min(0).max(100),
  scoreBreakdown: scoreBreakdownSchema,
  matchScore: z.number().min(0).max(100),
  hiringProbability: z.number().min(0).max(95),
  probabilityBand: z.enum(["High", "Moderate", "Stretch", "Low"]),
  probabilityDrivers: z.array(z.string()).length(3),
  realtimeRequiredSkills: z.object({ core: z.array(z.string()), trendingInDemand: z.array(z.string()), niceToHave: z.array(z.string()) }),
  projectedSkills: z.array(z.string()),
  executionMode: z.enum(["ai", "heuristic"]),
});

export async function uploadResume(file: Express.Multer.File, apiKey?: string) {
  return ingestResumeBuffer(file.originalname, file.buffer, file.mimetype, apiKey);
}

export async function ingestResumeBuffer(
  fileName: string,
  buffer: Buffer,
  mimeType = "application/pdf",
  apiKey?: string,
) {
  if (buffer.length > MAX_DOCUMENT_UPLOAD_BYTES || buffer.length === 0) {
    throw new HttpError(400, `Upload a non-empty PDF, DOCX, PNG, JPG, JPEG, or WEBP file no larger than ${MAX_DOCUMENT_UPLOAD_LABEL}.`);
  }
  let extraction;
  try {
    extraction = await extractDocument(buffer, fileName, mimeType, apiKey);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(400, "Unable to extract text from the uploaded file.");
  }
  const imageInput = extraction.format === "png" || extraction.format === "jpeg" || extraction.format === "webp"
    ? {
      data: buffer,
      mimeType: extraction.format === "png" ? "image/png" : extraction.format === "webp" ? "image/webp" : "image/jpeg",
    }
    : undefined;
  await assertValidResumeDocument(extraction.rawText, {
    pageCount: extraction.pageCount,
    apiKey,
    image: imageInput,
  });
  const deterministicProfile = parseResumeProfile(extraction.rawText);
  const parsedProfileResult = await generateJson(
    `Extract a resume profile from the supplied text. Do not infer missing facts; use null for missing contact values and empty arrays for absent sections. Keep experience bullets and project descriptions faithful to the source. Text:\n${extraction.rawText.slice(0, 18000)}`,
    parsedProfileSchema,
    () => deterministicProfile,
    {
      apiKey,
      ...(extraction.format === "png" || extraction.format === "jpeg" || extraction.format === "webp"
        ? {
          image: {
            data: buffer,
            mimeType: extraction.format === "png" ? "image/png" : extraction.format === "webp" ? "image/webp" : "image/jpeg",
          },
        }
        : {}),
    },
  );
  const aiProfile = parsedProfileResult.data;
  const parsedProfile = {
    contact: {
      name: aiProfile.contact.name?.trim() || deterministicProfile.contact.name,
      email: aiProfile.contact.email?.trim() || deterministicProfile.contact.email,
      phone: (aiProfile.contact.phone && aiProfile.contact.phone.replace(/\D/gu, "").length >= 10)
        ? aiProfile.contact.phone
        : deterministicProfile.contact.phone,
      location: aiProfile.contact.location?.trim() || deterministicProfile.contact.location,
      links: aiProfile.contact.links.length ? aiProfile.contact.links : deterministicProfile.contact.links,
    },
    summary: aiProfile.summary.trim() || deterministicProfile.summary,
    skills: normalizeSkillList([...deterministicProfile.skills, ...aiProfile.skills], true),
    experience: aiProfile.experience.length ? aiProfile.experience : deterministicProfile.experience,
    projects: aiProfile.projects.length ? aiProfile.projects : deterministicProfile.projects,
    education: aiProfile.education.length ? aiProfile.education : deterministicProfile.education,
  };
  const now = new Date().toISOString();
  const parserTraps = extraction.parserTraps.slice();
  if (["png", "jpeg", "webp"].includes(extraction.format)) {
    parserTraps.push({
      severity: "medium",
      type: "image_only_resume",
      page: 1,
      snippet: extraction.rawText.slice(0, 100),
      fixAdvice: "Image resumes rely on OCR and can lose layout or text details. A text-based PDF or DOCX usually earns a more reliable ATS score.",
    });
  }
  const fileType: ResumeRecord["fileType"] = extraction.format === "pdf"
    ? "application/pdf"
    : extraction.format === "docx"
      ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      : extraction.format === "png"
        ? "image/png"
        : extraction.format === "webp"
          ? "image/webp"
          : "image/jpeg";
  const resume: ResumeRecord = {
    id: newId(),
    fileName,
    fileType,
    fileSize: buffer.length,
    pageCount: extraction.pageCount,
    storagePath: `${newId()}.${extraction.format === "jpeg" ? "jpg" : extraction.format}`,
    rawText: extraction.rawText,
    extractedPages: extraction.pages,
    parserTraps,
    parsedProfile,
    selectedDreamJob: null,
    createdAt: now,
    updatedAt: now,
  };
  await saveResume(resume, buffer);
  return uploadResponseSchema.parse({ resume, executionMode: parsedProfileResult.executionMode });
}

export async function getResumeOrThrow(id: string): Promise<ResumeRecord> {
  const resume = await getResume(id);
  if (!resume) throw new HttpError(404, "Resume not found.");
  return resume;
}

export async function getResumeFile(id: string) {
  const resume = await getResumeOrThrow(id);
  try {
    return { resume, file: await readResumeFile(resume) };
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT") {
      throw new HttpError(404, "Resume file not found.");
    }
    throw error;
  }
}

export async function listResumeSummaries(): Promise<ResumeSummary[]> {
  return (await listResumes()).map(({ id, fileName, fileType, fileSize, pageCount, selectedDreamJob, createdAt, updatedAt }) => ({
    id, fileName, fileType, fileSize, pageCount, selectedDreamJob, createdAt, updatedAt,
  }));
}

export async function removeResume(id: string): Promise<{ deleted: true }> {
  if (!(await deleteResume(id))) throw new HttpError(404, "Resume not found.");
  return deleteResponseSchema.parse({ deleted: true });
}

export async function simulateResumeScore(
  id: string,
  input: z.infer<typeof simulateScoreRequestSchema>,
) {
  const resume = await getResumeOrThrow(id);
  const skills = input.skills
    ? normalizeSkillList(input.skills, true)
    : resume.parsedProfile.skills;
  const bullets = input.bullets ?? resumeBulletsForScore(resume);
  const targetRoleName = input.targetRole ?? resume.selectedDreamJob ?? roleCatalog
    .map((role) => ({ role, matchScore: calculateShortlistProbability(resume, role, { skills, bullets }).matchScore }))
    .sort((a, b) => b.matchScore - a.matchScore)[0]?.role.title ?? "Backend Developer";
  const role = resolveRole(targetRoleName) ?? requiredSkillsForCustomRole(targetRoleName);
  const overrides = { skills, bullets };
  const atsScore = calculateAtsScore(resume, overrides);
  const probability = calculateShortlistProbability(resume, role, overrides);
  return simulateScoreResponseSchema.parse({
    targetRole: role.title,
    score: atsScore.overall,
    scoreBreakdown: atsScore,
    ...probability,
    projectedSkills: skills,
    executionMode: "heuristic",
  });
}

function resumeBulletsForScore(resume: ResumeRecord): string[] {
  return [
    ...resume.parsedProfile.experience.flatMap((entry) => entry.bullets),
    ...resume.parsedProfile.projects.flatMap((project) => project.bullets),
  ];
}
