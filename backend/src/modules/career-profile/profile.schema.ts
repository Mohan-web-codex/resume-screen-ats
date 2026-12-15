import { z } from "zod";

const boundedText = z.string().max(8000);
const boundedList = z.array(z.string().max(2000)).max(100);
const idSchema = z.string().max(100);

export const workingStatusSchema = z.enum([
  "student_fresher",
  "employed_fulltime",
  "employed_parttime",
  "internship",
  "freelance",
  "actively_looking",
  "career_break",
  "",
]);

export const workModeSchema = z.enum(["On-site", "Hybrid", "Remote", "Open to All", ""]);

export const profilePersonalSchema = z.object({
  fullName: boundedText,
  headline: boundedText,
  dateOfBirth: z.string().max(40),
  age: z.number().int().min(0).max(130).nullable().optional(),
  gender: boundedText,
  email: boundedText,
  phone: boundedText,
  location: boundedText,
  nationality: boundedText,
  workAuthorization: boundedText,
  languages: boundedList,
  portfolioUrl: z.string().max(2048),
  photoUrl: z.string().max(524288).optional(),
});

export const profileWorkingStatusSchema = z.object({
  status: workingStatusSchema,
  currentRole: boundedText,
  currentOrganization: boundedText,
  totalExperienceYears: z.number().min(0).max(80).nullable(),
  noticePeriod: boundedText,
  workMode: workModeSchema,
  targetDreamRole: boundedText,
  expectedCompensation: boundedText,
});

export const profileExperienceSchema = z.object({
  id: idSchema,
  role: boundedText,
  organization: boundedText,
  location: boundedText,
  startDate: boundedText,
  endDate: boundedText,
  current: z.boolean(),
  bullets: boundedList,
});

export const profileProjectSchema = z.object({
  id: idSchema,
  name: boundedText,
  role: boundedText,
  techStack: boundedList,
  link: z.string().max(2048),
  bullets: boundedList,
});

export const profileEducationSchema = z.object({
  id: idSchema,
  degree: boundedText,
  institution: boundedText,
  location: boundedText,
  startDate: boundedText,
  endDate: boundedText,
  score: boundedText,
  coursework: boundedList,
});

export const profileCertificationSchema = z.object({
  id: idSchema,
  name: boundedText,
  issuer: boundedText,
  date: boundedText,
  credentialId: boundedText,
});

export const profileAchievementSchema = z.object({
  id: idSchema,
  title: boundedText,
  organizer: boundedText,
  date: boundedText,
  category: z.enum(["hackathon", "award", "publication", "milestone", "other"]),
  description: boundedText,
});

export const userCareerProfileSchema = z.object({
  id: z.string().uuid(),
  personal: profilePersonalSchema,
  workingStatus: profileWorkingStatusSchema,
  summary: boundedText,
  skills: boundedList,
  experience: z.array(profileExperienceSchema).max(50),
  projects: z.array(profileProjectSchema).max(50),
  education: z.array(profileEducationSchema).max(50),
  certifications: z.array(profileCertificationSchema).max(100),
  achievements: z.array(profileAchievementSchema).max(100),
  linkedResumeId: z.string().uuid().nullable(),
  updatedAt: z.string().datetime(),
});

export const partialExistingProfileSchema = z.object({
  id: z.string().uuid().optional(),
  personal: profilePersonalSchema.partial().optional(),
  workingStatus: profileWorkingStatusSchema.partial().optional(),
  summary: boundedText.optional(),
  skills: boundedList.optional(),
  experience: z.array(profileExperienceSchema).max(50).optional(),
  projects: z.array(profileProjectSchema).max(50).optional(),
  education: z.array(profileEducationSchema).max(50).optional(),
  certifications: z.array(profileCertificationSchema).max(100).optional(),
  achievements: z.array(profileAchievementSchema).max(100).optional(),
  linkedResumeId: z.string().uuid().nullable().optional(),
  updatedAt: z.string().datetime().optional(),
});

export const fromResumeRequestSchema = z.object({
  existingProfile: partialExistingProfileSchema.optional(),
}).optional().default({});
export const enrichFromFileRequestSchema = z.object({
  existingProfile: partialExistingProfileSchema.optional(),
  mode: z.enum(["create", "merge"]),
}).superRefine((value, context) => {
  if (value.mode === "merge" && !value.existingProfile) {
    context.addIssue({ code: "custom", path: ["existingProfile"], message: "An existing profile is required for merge mode." });
  }
});

export const evaluateProfileRequestSchema = userCareerProfileSchema;
export const syncProfileRequestSchema = userCareerProfileSchema;
export const vaultSaveRequestSchema = userCareerProfileSchema;
export const profileIdParamSchema = z.string().uuid();
export const profilePinHashSchema = z.string().regex(/^[a-fA-F0-9]{64}$/u).transform((value) => value.toLowerCase());

export const missingProfileFieldSchema = z.object({
  key: z.string(),
  group: z.enum(["personal", "working_status", "background"]),
  label: z.string(),
  prompt: z.string(),
  inputType: z.enum(["text", "date", "select", "multiselect", "number", "textarea"]),
  options: z.array(z.string()).optional(),
  requiredForAccuracy: z.boolean(),
});

export const profileEvaluationResponseSchema = z.object({
  profile: userCareerProfileSchema,
  extractedFields: z.array(z.string()),
  missingFields: z.array(missingProfileFieldSchema),
  completenessPercent: z.number().min(0).max(100),
  executionMode: z.enum(["ai", "heuristic"]),
});
export const syncProfileResponseSchema = z.object({
  resumeId: z.string().uuid(),
  atsScore: z.number().int().min(0).max(100),
  profile: userCareerProfileSchema,
});
export const vaultProfileResponseSchema = z.object({ profile: userCareerProfileSchema });
export const vaultDeleteResponseSchema = z.object({ deleted: z.literal(true) });

const extractedResumeProfileSchema = z.object({
  personal: profilePersonalSchema.partial().optional(),
  workingStatus: profileWorkingStatusSchema.partial().optional(),
  summary: boundedText.optional(),
  skills: boundedList.optional(),
  experience: z.array(profileExperienceSchema).max(50).optional(),
  projects: z.array(profileProjectSchema).max(50).optional(),
  education: z.array(profileEducationSchema).max(50).optional(),
  certifications: z.array(profileCertificationSchema).max(100).optional(),
  achievements: z.array(profileAchievementSchema).max(100).optional(),
});

export type ExistingProfileInput = z.infer<typeof partialExistingProfileSchema>;
export type ExtractedResumeProfile = z.infer<typeof extractedResumeProfileSchema>;
export type UserCareerProfileInput = z.infer<typeof userCareerProfileSchema>;
export { extractedResumeProfileSchema };
