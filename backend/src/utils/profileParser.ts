import type { ParsedProfile } from "../../../shared/types/resume.types.js";
import { extractCanonicalSkills, normalizeSkillKey, parseSkillLines } from "./skillTaxonomy.js";

type ResumeSection = "intro" | "summary" | "skills" | "experience" | "projects" | "education" | "ignored";

const headings = new Map<string, ResumeSection>([
  ["summary", "summary"],
  ["professional summary", "summary"],
  ["objective", "summary"],
  ["career objective", "summary"],
  ["technical skills", "skills"],
  ["skills", "skills"],
  ["core competencies", "skills"],
  ["technical competencies", "skills"],
  ["experience", "experience"],
  ["work experience", "experience"],
  ["professional experience", "experience"],
  ["employment", "experience"],
  ["work history", "experience"],
  ["projects", "projects"],
  ["project experience", "projects"],
  ["personal projects", "projects"],
  ["academic projects", "projects"],
  ["education", "education"],
  ["certifications", "ignored"],
  ["certificates", "ignored"],
  ["achievements", "ignored"],
  ["awards", "ignored"],
  ["publications", "ignored"],
  ["profile", "ignored"],
  ["resume", "ignored"],
  ["cv", "ignored"],
]);

function cleanLine(line: string): string {
  return line.replace(/^[\s•●▪*-]+/u, "").trim();
}

function normalizeHeading(line: string): string {
  return cleanLine(line)
    .replace(/^\d{1,2}\s*[.)-]\s*/u, "")
    .replace(/[:：|]+$/u, "")
    .replace(/\s+/gu, " ")
    .trim()
    .toLowerCase();
}

function extractPhone(rawText: string): string | null {
  const candidates = Array.from(rawText.matchAll(
    /(^|[^\d])((?:\+\d{1,3}[\s.-]?)?(?:\(?\d{2,5}\)?[\s.-]?)?\d{3,5}(?:[\s.-]\d{3,5}){1,2})(?!\d)/gmu,
  ), (match) => match[2].trim());
  return candidates
    .filter((candidate) => {
      const digits = candidate.replace(/\D/gu, "").length;
      return digits >= 10 && digits <= 15;
    })
    .sort((a, b) => b.replace(/\D/gu, "").length - a.replace(/\D/gu, "").length)[0] ?? null;
}

function isBullet(line: string): boolean {
  return /^[\s•●▪*-]/u.test(line);
}

function looksLikeExperienceHeading(line: string): boolean {
  return /\b(?:at|@)\b|\b(?:19|20)\d{2}\b|[|]/iu.test(line) ||
    (line.split(/\s+/u).length <= 6 && !/[.!?]/u.test(line));
}

function parseExperience(lines: string[]): ParsedProfile["experience"] {
  const entries: ParsedProfile["experience"] = [];
  for (const rawLine of lines) {
    const line = cleanLine(rawLine);
    if (!line) continue;
    const current = entries[entries.length - 1];
    if (current && (isBullet(rawLine) || !looksLikeExperienceHeading(line))) {
      current.bullets.push(line);
      continue;
    }
    const [title, organization = ""] = line.split(/\s+(?:at|@)\s+/iu, 2);
    entries.push({
      title,
      organization,
      dates: line.match(/\b(?:19|20)\d{2}(?:\s*[-–]\s*(?:present|(?:19|20)\d{2}))?\b/iu)?.[0] ?? "",
      bullets: [],
    });
  }
  return entries;
}

function parseProjects(lines: string[]): ParsedProfile["projects"] {
  const projects: ParsedProfile["projects"] = [];
  for (const rawLine of lines) {
    const line = cleanLine(rawLine);
    if (!line) continue;
    const current = projects[projects.length - 1];
    if (current && (isBullet(rawLine) || line.split(/\s+/u).length > 7 || /[.!?]/u.test(line))) {
      current.bullets.push(line);
    } else {
      projects.push({ name: line, bullets: [] });
    }
  }
  return projects;
}

function isEducationLine(line: string): boolean {
  return /\b(?:associate|bachelor|master|doctorate|ph\.?\s?d|degree|diploma|university|college|institute|gpa|cgpa|graduat(?:e|ed|ion)|b\.?\s?(?:a|s|sc|tech|eng|com)|m\.?\s?(?:a|s|sc|tech|eng|com)|mba|bca|mca)\b/iu.test(line);
}

export function parseResumeProfile(rawText: string): ParsedProfile {
  const lines = rawText.split(/\r?\n/u).map((line) => line.trim()).filter(Boolean);
  const email = rawText.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/iu)?.[0] ?? null;
  const phone = extractPhone(rawText);
  const links = Array.from(rawText.matchAll(/(?:https?:\/\/|www\.)[^\s)]+/giu), (match) => match[0]);
  const introLines = lines.filter((line) => !line.includes("@") && !/(?:https?:\/\/|www\.)/iu.test(line));
  const firstLine = introLines.find((line) => {
    const digits = line.replace(/\D/gu, "").length;
    return line.length > 1 && digits < 8 && !headings.has(normalizeHeading(line));
  }) ?? null;
  const name = firstLine?.replace(/(?:[\s|,:–—-]+(?:PROFILE|SUMMARY|RESUME|CV))+\s*$/iu, "").trim() || null;
  const sections: Record<ResumeSection, string[]> = {
    intro: [],
    summary: [],
    skills: [],
    experience: [],
    projects: [],
    education: [],
    ignored: [],
  };
  let currentSection: ResumeSection = "intro";
  for (const line of lines) {
    const section = headings.get(normalizeHeading(line));
    if (section) {
      currentSection = section;
    } else {
      sections[currentSection].push(line);
    }
  }

  const indexedSkills = extractCanonicalSkills(rawText);
  const sectionSkills = parseSkillLines(sections.skills);
  const skills = Array.from(new Map(
    [...sectionSkills, ...indexedSkills].map((skill) => [normalizeSkillKey(skill), skill]),
  ).values());
  const introSummary = sections.intro.filter((line) => {
    const normalized = normalizeHeading(line);
    return line !== firstLine && !line.includes("@") && !phone?.includes(line) &&
      !/(?:https?:\/\/|www\.)/iu.test(line) && !headings.has(normalized);
  });
  const summary = (sections.summary.length ? sections.summary : introSummary.slice(0, 3))
    .map(cleanLine)
    .join(" ")
    .slice(0, 700);
  const location = lines.find((line) => /,\s*[A-Z]{2}\b/u.test(line) || /\b(remote|hybrid)\b/iu.test(line)) ?? null;

  return {
    contact: { name, email, phone, location, links },
    summary,
    skills,
    experience: parseExperience(sections.experience),
    projects: parseProjects(sections.projects),
    education: sections.education
      .filter(isEducationLine)
      .map((line) => ({ institution: cleanLine(line), qualification: "", dates: "" })),
  };
}
