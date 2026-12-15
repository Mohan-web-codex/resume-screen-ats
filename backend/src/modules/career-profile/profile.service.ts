import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type {
  MissingProfileField,
  ProfileEvaluationResult,
  UserCareerProfile,
} from "../../../../shared/types/career-profile.types.js";
import type { ResumeDraft } from "../../../../shared/types/creator.types.js";
import type { ResumeRecord } from "../../../../shared/types/resume.types.js";
import {
  deleteCareerProfileVaultRecord,
  getCareerProfileVaultRecord,
  newId,
  saveCareerProfileVaultRecord,
  type CareerProfileVaultRecord,
} from "../../config/db.js";
import { generateJson, type JsonImageInput } from "../../config/llm.js";
import { calculateAtsScore } from "../../utils/atsScoring.js";
import { extractDocument } from "../../utils/documentExtractor.js";
import { HttpError, ProfileLockedError } from "../../utils/http.js";
import { parseResumeProfile } from "../../utils/profileParser.js";
import { assertValidResumeDocument } from "../../utils/resumeVerifier.js";
import { extractCanonicalSkills } from "../../utils/skillTaxonomy.js";
import { getResumeOrThrow } from "../resumes/resumes.service.js";
import { saveAndAnalyzeDraft } from "../resume-creator/creator.service.js";
import {
  extractedResumeProfileSchema,
  type ExistingProfileInput,
  type ExtractedResumeProfile,
  type UserCareerProfileInput,
  userCareerProfileSchema,
} from "./profile.schema.js";

const fieldPrompts: MissingProfileField[] = [
  { key: "personal.fullName", group: "personal", label: "Full name", prompt: "What name should appear on your career profile?", inputType: "text", requiredForAccuracy: true },
  { key: "personal.headline", group: "personal", label: "Professional headline", prompt: "What role or professional headline best describes you?", inputType: "text", requiredForAccuracy: false },
  { key: "personal.dateOfBirth", group: "personal", label: "Date of birth", prompt: "What is your date of birth? You may leave this blank.", inputType: "date", requiredForAccuracy: false },
  { key: "personal.gender", group: "personal", label: "Gender", prompt: "Would you like to provide your gender? You may leave this blank.", inputType: "select", options: ["Woman", "Man", "Non-binary", "Prefer not to say", "Self-describe"], requiredForAccuracy: false },
  { key: "personal.email", group: "personal", label: "Email", prompt: "What email address should employers use to contact you?", inputType: "text", requiredForAccuracy: true },
  { key: "personal.phone", group: "personal", label: "Phone", prompt: "What phone number should employers use to contact you?", inputType: "text", requiredForAccuracy: true },
  { key: "personal.location", group: "personal", label: "Location", prompt: "What city, region, or country are you based in?", inputType: "text", requiredForAccuracy: true },
  { key: "personal.nationality", group: "personal", label: "Nationality", prompt: "Would you like to provide your nationality?", inputType: "text", requiredForAccuracy: false },
  { key: "personal.workAuthorization", group: "personal", label: "Work authorization", prompt: "What work authorization should recruiters know about?", inputType: "text", requiredForAccuracy: false },
  { key: "personal.languages", group: "personal", label: "Languages", prompt: "Which languages do you speak, and at what level if relevant?", inputType: "multiselect", requiredForAccuracy: false },
  { key: "personal.portfolioUrl", group: "personal", label: "Portfolio website", prompt: "Do you have a personal portfolio website to include?", inputType: "text", requiredForAccuracy: false },
  { key: "workingStatus.status", group: "working_status", label: "Current working status", prompt: "Which option best describes your current working status?", inputType: "select", options: ["student_fresher", "employed_fulltime", "employed_parttime", "internship", "freelance", "actively_looking", "career_break"], requiredForAccuracy: true },
  { key: "workingStatus.currentRole", group: "working_status", label: "Current role", prompt: "What is your current or most recent role?", inputType: "text", requiredForAccuracy: false },
  { key: "workingStatus.currentOrganization", group: "working_status", label: "Current organization", prompt: "Who is your current or most recent organization?", inputType: "text", requiredForAccuracy: false },
  { key: "workingStatus.totalExperienceYears", group: "working_status", label: "Years of experience", prompt: "How many years of professional experience do you have?", inputType: "number", requiredForAccuracy: true },
  { key: "workingStatus.noticePeriod", group: "working_status", label: "Notice period", prompt: "What is your notice period or availability?", inputType: "text", requiredForAccuracy: false },
  { key: "workingStatus.workMode", group: "working_status", label: "Preferred work mode", prompt: "Which work mode do you prefer?", inputType: "select", options: ["On-site", "Hybrid", "Remote", "Open to All"], requiredForAccuracy: false },
  { key: "workingStatus.targetDreamRole", group: "working_status", label: "Target role", prompt: "What role are you targeting next?", inputType: "text", requiredForAccuracy: true },
  { key: "workingStatus.expectedCompensation", group: "working_status", label: "Expected compensation", prompt: "Would you like to share your expected compensation?", inputType: "text", requiredForAccuracy: false },
  { key: "summary", group: "background", label: "Professional summary", prompt: "Add a short professional summary grounded in your experience.", inputType: "textarea", requiredForAccuracy: false },
  { key: "skills", group: "background", label: "Skills", prompt: "Add the skills you want considered in resume analysis.", inputType: "multiselect", requiredForAccuracy: true },
  { key: "experience", group: "background", label: "Work experience", prompt: "Add your relevant work or internship experience.", inputType: "textarea", requiredForAccuracy: false },
  { key: "projects", group: "background", label: "Projects", prompt: "Add projects that demonstrate your skills.", inputType: "textarea", requiredForAccuracy: false },
  { key: "education", group: "background", label: "Education", prompt: "Add at least one education or training record.", inputType: "textarea", requiredForAccuracy: true },
  { key: "certifications", group: "background", label: "Certifications", prompt: "Add any relevant certifications or courses.", inputType: "textarea", requiredForAccuracy: false },
  { key: "achievements", group: "background", label: "Achievements", prompt: "Add any awards, publications, milestones, or other achievements.", inputType: "textarea", requiredForAccuracy: false },
];

function emptyProfile(id: string, linkedResumeId: string | null): UserCareerProfile {
  return {
    id,
    personal: {
      fullName: "",
      headline: "",
      dateOfBirth: "",
      age: null,
      gender: "",
      email: "",
      phone: "",
      location: "",
      nationality: "",
      workAuthorization: "",
      languages: [],
      portfolioUrl: "",
    },
    workingStatus: {
      status: "",
      currentRole: "",
      currentOrganization: "",
      totalExperienceYears: null,
      noticePeriod: "",
      workMode: "",
      targetDreamRole: "",
      expectedCompensation: "",
    },
    summary: "",
    skills: [],
    experience: [],
    projects: [],
    education: [],
    certifications: [],
    achievements: [],
    linkedResumeId,
    updatedAt: new Date().toISOString(),
  };
}

function calculateAge(dateOfBirth: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(dateOfBirth)) return null;
  const [year, month, day] = dateOfBirth.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  const today = new Date();
  let age = today.getUTCFullYear() - year;
  if (today.getUTCMonth() < month - 1 || (today.getUTCMonth() === month - 1 && today.getUTCDate() < day)) age -= 1;
  return age >= 0 && age <= 130 ? age : null;
}

function labeledValue(text: string, labels: string): string {
  const matcher = new RegExp(`^\\s*(?:${labels})\\s*[:\\-]\\s*(.+)$`, "iu");
  for (const line of text.split(/\r?\n/u)) {
    const match = line.match(matcher);
    if (match?.[1]) return match[1].trim();
  }
  return "";
}

function parseDateOfBirth(text: string): string {
  const source = labeledValue(text, "date of birth|birth date|dob");
  if (!source) return "";
  const iso = source.match(/\b(\d{4})-(\d{2})-(\d{2})\b/u);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const numeric = source.match(/\b(\d{1,2})[/. -](\d{1,2})[/. -](\d{4})\b/u);
  if (numeric) {
    const [, first, second, year] = numeric;
    const day = Number(first) > 12 ? Number(first) : Number(second);
    const month = Number(first) > 12 ? Number(second) : Number(first);
    return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }
  const words = source.match(/\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2},?\s+\d{4}\b/iu);
  if (!words) return "";
  const parsed = new Date(words[0]);
  return Number.isNaN(parsed.getTime()) ? "" : parsed.toISOString().slice(0, 10);
}

function parseExperienceYears(
  experience: UserCareerProfile["experience"],
  text: string,
  educationCount = 0,
): number | null {
  const explicit = labeledValue(text, "total experience|years of experience|experience");
  const explicitYears = explicit.match(/\b(\d+(?:\.\d+)?)\s*\+?\s*(?:years?|yrs?)\b/iu);
  if (explicitYears) return Math.min(80, Number(explicitYears[1]));
  const startYears = experience.map((item) => item.startDate.match(/\b(?:19|20)\d{2}\b/u)?.[0])
    .filter((year): year is string => Boolean(year))
    .map(Number);
  if (startYears.length) {
    return Math.max(0, Math.min(80, new Date().getFullYear() - Math.min(...startYears)));
  }
  if (experience.length === 0 && (educationCount > 0 || /\b(?:fresher|student|graduate)\b/iu.test(text))) {
    return 0;
  }
  return null;
}

function parseStartAndEndDate(dates: string): { startDate: string; endDate: string; current: boolean } {
  const current = /\b(?:present|current|ongoing|now)\b/iu.test(dates);
  const matches = Array.from(
    dates.matchAll(/\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s*['’]?\d{2,4}|\b(?:0?[1-9]|1[0-2])\/(?:19|20)?\d{2}|\b(?:19|20)\d{2}\b/giu),
    (match) => match[0].trim(),
  );
  return {
    startDate: matches[0] ?? "",
    endDate: current ? "" : (matches.length > 1 ? matches[matches.length - 1] : ""),
    current,
  };
}

function extractEducationScore(line: string): string {
  const match = line.match(/\b(?:cgpa|gpa)\s*[:\-]?\s*(\d+(?:\.\d+)?(?:\s*\/\s*\d+(?:\.\d+)?)?)|\b(\d{2}(?:\.\d+)?%)/iu);
  if (!match) return "";
  return match[1] ? `${match[1]}` : (match[2] ?? "");
}

function extractHeadlineFromFirstLine(line: string | undefined): string {
  if (!line || !line.includes("|")) return "";
  const parts = line.split(/\s*\|\s*/u).map((part) => part.trim()).filter(Boolean);
  if (parts.length < 2) return "";
  const candidate = parts[1];
  if (candidate.includes("@") || /\d{5,}/u.test(candidate)) return "";
  return candidate.slice(0, 120);
}

function createHeuristicExtraction(resume: Pick<ResumeRecord, "rawText" | "parsedProfile">): ExtractedResumeProfile {
  const source = resume.rawText;
  const parsed = resume.parsedProfile;
  const lines = source.split(/\r?\n/u).map((line) => line.trim()).filter(Boolean);
  const email = parsed.contact.email ?? source.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/iu)?.[0] ?? "";
  const phone = parsed.contact.phone ?? "";
  const experience = parsed.experience.map((item) => {
    const parsedDates = parseStartAndEndDate(item.dates);
    return {
      id: newId(),
      role: item.title,
      organization: item.organization,
      location: "",
      startDate: parsedDates.startDate,
      endDate: parsedDates.endDate,
      current: parsedDates.current,
      bullets: item.bullets,
    };
  });
  const education = parsed.education.map((item) => {
    const parsedDates = parseStartAndEndDate(item.dates);
    return {
      id: newId(),
      degree: item.qualification,
      institution: item.institution,
      location: "",
      startDate: parsedDates.startDate,
      endDate: parsedDates.endDate || (item.dates.match(/\b(?:19|20)\d{2}\b/gu)?.at(-1) ?? ""),
      score: extractEducationScore(`${item.qualification} ${item.institution}`),
      coursework: [],
    };
  });
  const projects = parsed.projects.map((item) => ({
    id: newId(),
    name: item.name,
    role: "",
    techStack: extractCanonicalSkills(item.bullets.join(" ")),
    link: "",
    bullets: item.bullets,
  }));
  const languageLine = labeledValue(source, "languages?");
  const languageValues = languageLine.split(/[,;/]/u).map((value) => value.trim()).filter(Boolean);
  const portfolioUrl = source.match(/https?:\/\/[^\s)|]+/iu)?.[0]?.replace(/[.,;]+$/u, "") ?? "";
  const currentExperience = experience.find((item) => item.current) ?? experience[0];
  const internship = experience.some((item) => /intern/iu.test(item.role));
  const hasCurrentRole = experience.some((item) => item.current);
  const status: UserCareerProfile["workingStatus"]["status"] = internship
    ? "internship"
    : hasCurrentRole
      ? "employed_fulltime"
      : experience.length
        ? "actively_looking"
        : education.length
          ? "student_fresher"
          : "";
  const birthDate = parseDateOfBirth(source);
  const extracted: ExtractedResumeProfile = {
    personal: {
      fullName: parsed.contact.name ?? lines[0] ?? "",
      headline: currentExperience?.role || extractHeadlineFromFirstLine(lines[0]),
      dateOfBirth: birthDate,
      age: calculateAge(birthDate),
      email,
      phone,
      location: parsed.contact.location ?? "",
      nationality: labeledValue(source, "nationality"),
      workAuthorization: labeledValue(source, "work authorization|work eligibility"),
      languages: languageValues,
      portfolioUrl,
    },
    workingStatus: {
      status,
      currentRole: currentExperience?.role ?? "",
      currentOrganization: currentExperience?.organization ?? "",
      totalExperienceYears: parseExperienceYears(experience, source, education.length),
    },
    summary: parsed.summary,
    skills: Array.from(new Set([...parsed.skills, ...extractCanonicalSkills(source)])),
    experience,
    projects,
    education,
    certifications: lines.filter((line) => /certif(?:ication|ied)|course completion/iu.test(line)).slice(0, 30)
      .map((line) => ({ id: newId(), name: line, issuer: "", date: "", credentialId: "" })),
    achievements: lines.filter((line) => /hackathon|award|winner|publication|finalist|scholarship/iu.test(line)).slice(0, 30)
      .map((line) => ({
        id: newId(),
        title: line,
        organizer: "",
        date: line.match(/\b(?:19|20)\d{2}\b/u)?.[0] ?? "",
        category: /hackathon/iu.test(line) ? "hackathon" : /publication/iu.test(line) ? "publication" : /award|winner|scholarship/iu.test(line) ? "award" : "other",
        description: "",
      })),
  };
  return extractedResumeProfileSchema.parse(extracted);
}

function mergeExtraction(
  base: ExtractedResumeProfile,
  candidate: ExtractedResumeProfile,
  rawText = "",
): ExtractedResumeProfile {
  const preferText = (current: string | undefined, previous: string | undefined) => current?.trim() ? current : previous;
  const personal = { ...base.personal, ...candidate.personal };
  for (const key of ["fullName", "headline", "dateOfBirth", "gender", "location", "nationality", "workAuthorization", "portfolioUrl"] as const) {
    personal[key] = preferText(personal[key], base.personal?.[key]) ?? "";
  }
  const candidateEmail = candidate.personal?.email?.trim() ?? "";
  personal.email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(candidateEmail) ? candidateEmail : (base.personal?.email ?? "");
  const candidatePhone = candidate.personal?.phone?.trim() ?? "";
  personal.phone = candidatePhone.replace(/\D/gu, "").length >= 10 ? candidatePhone : (base.personal?.phone ?? "");

  if (!personal.languages?.length) personal.languages = base.personal?.languages ?? [];
  if (personal.age == null) personal.age = base.personal?.age ?? null;
  const workingStatus = { ...base.workingStatus, ...candidate.workingStatus };
  for (const key of ["currentRole", "currentOrganization", "noticePeriod", "targetDreamRole", "expectedCompensation"] as const) {
    workingStatus[key] = preferText(workingStatus[key], base.workingStatus?.[key]) ?? "";
  }
  if (!workingStatus.status) workingStatus.status = base.workingStatus?.status ?? "";
  if (workingStatus.totalExperienceYears == null) workingStatus.totalExperienceYears = base.workingStatus?.totalExperienceYears ?? null;
  if (!workingStatus.workMode) workingStatus.workMode = base.workingStatus?.workMode ?? "";
  const arrayOrBase = <T>(candidateValues: T[] | undefined, baseValues: T[] | undefined) =>
    candidateValues?.length ? candidateValues : baseValues ?? [];

  const loweredSource = rawText.toLowerCase();
  const baseSkills = base.skills ?? [];
  const verifiedCandidateSkills = (candidate.skills ?? []).filter((skill) => {
    const trimmed = skill.trim();
    if (!trimmed) return false;
    if (!loweredSource) return true;
    return loweredSource.includes(trimmed.toLowerCase()) ||
      baseSkills.some((b) => b.toLowerCase() === trimmed.toLowerCase());
  });
  const dedupedSkills = Array.from(
    new Map(
      [...baseSkills, ...verifiedCandidateSkills].map((skill) => [skill.trim().toLowerCase(), skill.trim()]),
    ).values(),
  );

  return extractedResumeProfileSchema.parse({
    ...base,
    ...candidate,
    personal,
    workingStatus,
    summary: preferText(candidate.summary, base.summary) ?? "",
    skills: dedupedSkills,
    experience: arrayOrBase(candidate.experience, base.experience),
    projects: arrayOrBase(candidate.projects, base.projects),
    education: arrayOrBase(candidate.education, base.education),
    certifications: arrayOrBase(candidate.certifications, base.certifications),
    achievements: arrayOrBase(candidate.achievements, base.achievements),
  });
}

function mergeExistingProfile(profile: UserCareerProfile, existing: ExistingProfileInput | undefined): UserCareerProfile {
  if (!existing) return profile;
  const entered = <T>(candidate: T | undefined, previous: T): T => {
    if (candidate === undefined || candidate === null) return previous;
    if (typeof candidate === "string" && !candidate.trim()) return previous;
    if (Array.isArray(candidate) && candidate.length === 0) return previous;
    return candidate;
  };
  const mergeList = <T>(previous: T[], candidate: T[] | undefined, getKey: (value: T) => string): T[] => {
    const values = [...(candidate ?? []), ...previous];
    const seen = new Set<string>();
    return values.filter((value) => {
      const key = getKey(value).trim().toLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  };
  const mergeStrings = (previous: string[], candidate: string[] | undefined) =>
    mergeList(previous, candidate, (value) => value);
  const mergeObjects = <T>(previous: T[], candidate: T[] | undefined, identity: (value: T) => string) =>
    mergeList(previous, candidate, identity);
  const personal = { ...profile.personal };
  for (const [key, value] of Object.entries(existing.personal ?? {})) {
    const field = key as keyof UserCareerProfile["personal"];
    (personal as Record<string, unknown>)[key] = entered(value, personal[field]);
  }
  const workingStatus = { ...profile.workingStatus };
  for (const [key, value] of Object.entries(existing.workingStatus ?? {})) {
    const field = key as keyof UserCareerProfile["workingStatus"];
    (workingStatus as Record<string, unknown>)[key] = entered(value, workingStatus[field]);
  }
  return userCareerProfileSchema.parse({
    ...profile,
    summary: entered(existing.summary, profile.summary),
    skills: mergeStrings(profile.skills, existing.skills),
    experience: mergeObjects(profile.experience, existing.experience, (item) =>
      `${item.role}|${item.organization}|${item.startDate}|${item.bullets[0] ?? ""}`),
    projects: mergeObjects(profile.projects, existing.projects, (item) => item.name),
    education: mergeObjects(profile.education, existing.education, (item) => `${item.degree}|${item.institution}`),
    certifications: mergeObjects(profile.certifications, existing.certifications, (item) =>
      `${item.credentialId}|${item.name}|${item.issuer}`),
    achievements: mergeObjects(profile.achievements, existing.achievements, (item) =>
      `${item.title}|${item.organizer}|${item.date}`),
    id: existing.id ?? profile.id,
    personal,
    workingStatus,
    linkedResumeId: existing.linkedResumeId ?? profile.linkedResumeId,
    updatedAt: new Date().toISOString(),
  });
}

function getProfileValue(profile: UserCareerProfile, key: string): unknown {
  return key.split(".").reduce<unknown>((current, part) => {
    if (!current || typeof current !== "object") return undefined;
    return (current as Record<string, unknown>)[part];
  }, profile);
}

function isMissingValue(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === "string") return !value.trim();
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

export function evaluateProfileGaps(profile: UserCareerProfile): { missingFields: MissingProfileField[]; completenessPercent: number } {
  const missingFields = fieldPrompts.filter((field) => isMissingValue(getProfileValue(profile, field.key)));
  const answered = fieldPrompts.length - missingFields.length;
  return {
    missingFields,
    completenessPercent: Math.round((answered / fieldPrompts.length) * 100),
  };
}

function listExtractedFields(extracted: ExtractedResumeProfile): string[] {
  const fields: string[] = [];
  for (const [group, values] of Object.entries(extracted)) {
    if (!values || typeof values !== "object" || Array.isArray(values)) {
      if (!isMissingValue(values)) fields.push(group);
      continue;
    }
    for (const [key, value] of Object.entries(values)) {
      if (!isMissingValue(value)) fields.push(`${group}.${key}`);
    }
  }
  return fields.sort();
}

function profileFromExtraction(extracted: ExtractedResumeProfile, id: string, resumeId: string | null): UserCareerProfile {
  const base = emptyProfile(id, resumeId);
  return userCareerProfileSchema.parse({
    ...base,
    personal: {
      ...base.personal,
      ...extracted.personal,
      age: calculateAge(extracted.personal?.dateOfBirth ?? ""),
    },
    workingStatus: { ...base.workingStatus, ...extracted.workingStatus },
    summary: extracted.summary ?? "",
    skills: extracted.skills ?? [],
    experience: extracted.experience ?? [],
    projects: extracted.projects ?? [],
    education: extracted.education ?? [],
    certifications: extracted.certifications ?? [],
    achievements: extracted.achievements ?? [],
  });
}

export async function buildProfileFromResume(
  resumeId: string,
  existingProfile: ExistingProfileInput | undefined,
  apiKey?: string,
): Promise<ProfileEvaluationResult> {
  const resume = await getResumeOrThrow(resumeId);
  const { extracted, executionMode } = await extractProfile(resume.rawText, resume.parsedProfile, apiKey);
  const profile = mergeExistingProfile(
    profileFromExtraction(extracted, existingProfile?.id ?? newId(), resumeId),
    existingProfile,
  );
  profile.personal.age = calculateAge(profile.personal.dateOfBirth);
  const { missingFields, completenessPercent } = evaluateProfileGaps(profile);
  return {
    profile: userCareerProfileSchema.parse(profile),
    extractedFields: listExtractedFields(extracted),
    missingFields,
    completenessPercent,
    executionMode,
  };
}

async function extractProfile(
  rawText: string,
  parsedProfile: ResumeRecord["parsedProfile"],
  apiKey?: string,
  image?: JsonImageInput,
): Promise<{ extracted: ExtractedResumeProfile; executionMode: "ai" | "heuristic" }> {
  const heuristic = createHeuristicExtraction({ rawText, parsedProfile });
  const generated = await generateJson(
    `Extract a structured career profile using only facts present in this resume. Do not invent identity, dates, status, skills, achievements, or compensation. Extract full name, headline, date of birth only if explicitly stated, email, phone, location, nationality, work authorization, languages, portfolio website, current/most recent role and organization, total experience years when supported, summary, skills, experience, projects, education, certifications, and achievements. Infer working status only when the resume clearly supports it; use an empty string when uncertain. Keep all user-entered profile data separate; this is resume evidence only. Return JSON matching the requested schema. Resume text:\n${rawText.slice(0, 20000)}`,
    extractedResumeProfileSchema,
    () => heuristic,
    { apiKey, image },
  );
  return {
    extracted: mergeExtraction(heuristic, generated.data, rawText),
    executionMode: generated.executionMode,
  };
}

export async function enrichProfileFromFile(
  file: Express.Multer.File,
  mode: "create" | "merge",
  existingProfile: ExistingProfileInput | undefined,
  apiKey?: string,
): Promise<ProfileEvaluationResult> {
  let extraction;
  try {
    extraction = await extractDocument(file.buffer, file.originalname, file.mimetype, apiKey);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(400, "Unable to extract profile details from the uploaded file.");
  }
  const image = extraction.format === "png" || extraction.format === "jpeg" || extraction.format === "webp"
    ? {
      data: file.buffer,
      mimeType: extraction.format === "png" ? "image/png" : extraction.format === "webp" ? "image/webp" : "image/jpeg",
    }
    : undefined;
  await assertValidResumeDocument(extraction.rawText, {
    pageCount: extraction.pageCount,
    apiKey,
    image,
  });
  const parsedProfile = parseResumeProfile(extraction.rawText);
  const { extracted, executionMode } = await extractProfile(extraction.rawText, parsedProfile, apiKey, image);
  const sourceProfile = profileFromExtraction(extracted, mode === "merge" ? existingProfile?.id ?? newId() : newId(), mode === "merge" ? existingProfile?.linkedResumeId ?? null : null);
  const profile = mode === "merge" ? mergeExistingProfile(sourceProfile, existingProfile) : sourceProfile;
  profile.personal.age = calculateAge(profile.personal.dateOfBirth);
  const { missingFields, completenessPercent } = evaluateProfileGaps(profile);
  return {
    profile: userCareerProfileSchema.parse(profile),
    extractedFields: listExtractedFields(extracted),
    missingFields,
    completenessPercent,
    executionMode,
  };
}

function normalizePortfolioUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (/^https?:\/\//iu.test(trimmed)) return trimmed;
  if (/^[a-z0-9.-]+\.[a-z]{2,}(?:\/.*)?$/iu.test(trimmed)) return `https://${trimmed}`;
  return trimmed;
}

function normalizeProfilePayload(input: UserCareerProfileInput): UserCareerProfile {
  return userCareerProfileSchema.parse({
    ...input,
    personal: {
      ...input.personal,
      email: input.personal.email.trim(),
      fullName: input.personal.fullName.trim(),
      portfolioUrl: normalizePortfolioUrl(input.personal.portfolioUrl),
      age: calculateAge(input.personal.dateOfBirth),
    },
    updatedAt: new Date().toISOString(),
  });
}

export function evaluateManualProfile(input: UserCareerProfileInput): ProfileEvaluationResult {
  const profile = normalizeProfilePayload(input);
  const { missingFields, completenessPercent } = evaluateProfileGaps(profile);
  return { profile, extractedFields: [], missingFields, completenessPercent, executionMode: "heuristic" };
}

function profileToCreatorDraft(profile: UserCareerProfile): ResumeDraft {
  return {
    personal: {
      fullName: profile.personal.fullName,
      headline: profile.personal.headline,
      email: profile.personal.email,
      phone: profile.personal.phone,
      location: profile.personal.location,
      portfolioUrl: profile.personal.portfolioUrl,
    },
    summary: profile.summary,
    skills: profile.skills.length ? [{ category: "Technical Skills", items: profile.skills }] : [],
    experience: profile.experience,
    projects: profile.projects,
    education: profile.education,
    certifications: profile.certifications,
    achievements: profile.achievements,
    activities: [],
  };
}

export async function syncProfileToResume(input: unknown) {
  const parsedInput = userCareerProfileSchema.parse(input);
  const profile = normalizeProfilePayload(parsedInput);
  const analysis = await saveAndAnalyzeDraft(profileToCreatorDraft(profile));
  const linkedProfile = userCareerProfileSchema.parse({
    ...profile,
    linkedResumeId: analysis.resume.id,
    updatedAt: new Date().toISOString(),
  });
  return {
    resumeId: analysis.resume.id,
    atsScore: calculateAtsScore(analysis.resume).overall,
    profile: linkedProfile,
  };
}

function pinHashesMatch(stored: string, supplied: string | undefined): boolean {
  if (!supplied || !/^[a-f0-9]{64}$/iu.test(stored) || !/^[a-f0-9]{64}$/iu.test(supplied)) return false;
  return timingSafeEqual(Buffer.from(stored, "hex"), Buffer.from(supplied, "hex"));
}

export async function saveProfileVault(
  profileId: string,
  input: unknown,
  suppliedPinHash?: string,
): Promise<UserCareerProfile> {
  const parsedInput = userCareerProfileSchema.parse(input);
  const profile = normalizeProfilePayload(parsedInput);
  if (profile.id !== profileId) throw new HttpError(400, "Profile ID must match the vault URL.");
  const current = await getCareerProfileVaultRecord(profileId);
  if (current?.pinHash && !pinHashesMatch(current.pinHash, suppliedPinHash)) throw new ProfileLockedError();
  const now = new Date().toISOString();
  const record: CareerProfileVaultRecord = {
    id: profileId,
    pinHash: suppliedPinHash ?? current?.pinHash ?? null,
    profile,
    createdAt: current?.createdAt ?? now,
    updatedAt: now,
  };
  await saveCareerProfileVaultRecord(record);
  return profile;
}

export async function getProfileVault(profileId: string, suppliedPinHash?: string): Promise<UserCareerProfile> {
  const record = await getCareerProfileVaultRecord(profileId);
  if (!record) throw new HttpError(404, "Career profile not found.");
  if (record.pinHash && !pinHashesMatch(record.pinHash, suppliedPinHash)) throw new ProfileLockedError();
  return userCareerProfileSchema.parse(record.profile);
}

export async function deleteProfileVault(profileId: string, suppliedPinHash?: string): Promise<void> {
  const record = await getCareerProfileVaultRecord(profileId);
  if (!record) throw new HttpError(404, "Career profile not found.");
  if (record.pinHash && !pinHashesMatch(record.pinHash, suppliedPinHash)) throw new ProfileLockedError();
  if (!(await deleteCareerProfileVaultRecord(profileId))) throw new HttpError(404, "Career profile not found.");
}
