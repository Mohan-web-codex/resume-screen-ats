import type { ParsedProfile } from "../../../shared/types/resume.types.js";
import { extractCanonicalSkills, normalizeSkillKey, parseSkillLines } from "./skillTaxonomy.js";

type ResumeSection = "intro" | "summary" | "skills" | "experience" | "projects" | "education" | "ignored";

const headings = new Map<string, ResumeSection>([
  ["summary", "summary"],
  ["professional summary", "summary"],
  ["profile summary", "summary"],
  ["about me", "summary"],
  ["objective", "summary"],
  ["career objective", "summary"],
  ["technical skills", "skills"],
  ["skills", "skills"],
  ["core competencies", "skills"],
  ["technical competencies", "skills"],
  ["skills & tools", "skills"],
  ["experience", "experience"],
  ["work experience", "experience"],
  ["professional experience", "experience"],
  ["employment", "experience"],
  ["work history", "experience"],
  ["internships", "experience"],
  ["internship experience", "experience"],
  ["projects", "projects"],
  ["project experience", "projects"],
  ["personal projects", "projects"],
  ["academic projects", "projects"],
  ["key projects", "projects"],
  ["major projects", "projects"],
  ["education", "education"],
  ["academics", "education"],
  ["academic background", "education"],
  ["educational qualification", "education"],
  ["educational qualifications", "education"],
  ["certifications", "ignored"],
  ["certificates", "ignored"],
  ["achievements", "ignored"],
  ["awards", "ignored"],
  ["publications", "ignored"],
  ["profile", "ignored"],
  ["resume", "ignored"],
  ["cv", "ignored"],
]);

const DATE_RANGE_REGEX = new RegExp(
  String.raw`(?:(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s*['’]?\d{2,4}|(?:0?[1-9]|1[0-2])\/(?:19|20)?\d{2}|(?:19|20)\d{2})\s*(?:[-–—]|to)\s*(?:present|current|ongoing|now|(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s*['’]?\d{2,4}|(?:0?[1-9]|1[0-2])\/(?:19|20)?\d{2}|(?:19|20)\d{2})`,
  "iu",
);

function normalizeText(raw: string): string {
  return raw
    .replace(/\u00a0/gu, " ")
    .replace(/[\uFFFD\uE000-\uF8FF]/gu, " ")
    .replace(/[‘’]/gu, "'")
    .replace(/[“”]/gu, "\"")
    .replace(/\r\n/gu, "\n")
    .replace(/^\s*\?\s+/gmu, "")
    .replace(/\s+\?\s+(?=[A-Za-z0-9@+])/gu, " • ");
}

function cleanLine(line: string): string {
  return line.replace(/^[\s?•●▪◦*-]+/u, "").trim();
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
    /(^|[^\d+])((?:\+\d{1,3}[\s.-]?)?(?:\(?\d{2,5}\)?[\s.-]?)?\d{3,5}(?:[\s.-]?\d{3,5}){1,2})(?!\d)/gmu,
  ), (match) => match[2].trim());
  return candidates
    .filter((candidate) => {
      if (/^(?:19|20)\d{2}\s*[-–—]\s*(?:19|20)\d{2}$/u.test(candidate)) return false;
      const digits = candidate.replace(/\D/gu, "").length;
      return digits >= 10 && digits <= 15;
    })
    .sort((a, b) => b.replace(/\D/gu, "").length - a.replace(/\D/gu, "").length)[0] ?? null;
}

function isBullet(line: string): boolean {
  return /^[\s•●▪◦*-]/u.test(line);
}

function looksLikeExperienceHeading(line: string): boolean {
  return /\b(?:at|@)\b|[|]/iu.test(line) ||
    DATE_RANGE_REGEX.test(line) ||
    /\b(?:19|20)\d{2}\b/iu.test(line) ||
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
    const dateMatch = line.match(DATE_RANGE_REGEX) ?? line.match(/\b(?:19|20)\d{2}(?:\s*[-–—]\s*(?:present|current|ongoing|now|(?:19|20)\d{2}))?\b/iu);
    const dates = dateMatch?.[0]?.trim() ?? "";
    const withoutDates = dates ? line.replace(dates, "").replace(/[|,;–—-]+$/u, "").trim() : line;
    const [titlePart, orgPart = ""] = withoutDates.split(/\s+(?:at|@|\|)\s+/iu, 2);
    entries.push({
      title: (titlePart || line).trim(),
      organization: orgPart.trim(),
      dates,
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
  return /\b(?:associate|bachelor|master|doctorate|ph\.?\s?d|degree|diploma|university|college|institute|school|gpa|cgpa|percentage|graduat(?:e|ed|ion)|b\.?\s?(?:a|e|s|sc|tech|eng|com)|m\.?\s?(?:a|e|s|sc|tech|eng|com)|mba|bca|mca)\b/iu.test(line);
}

function parseEducation(lines: string[]): ParsedProfile["education"] {
  const entries: ParsedProfile["education"] = [];
  for (const rawLine of lines) {
    const line = cleanLine(rawLine);
    if (!line || !isEducationLine(line)) continue;
    const dateMatch = line.match(DATE_RANGE_REGEX) ?? line.match(/\b(?:19|20)\d{2}\b/u);
    const dates = dateMatch?.[0]?.trim() ?? "";
    const scoreMatch = line.match(/\b(?:cgpa|gpa)\s*[:\-]?\s*\d+(?:\.\d+)?(?:\s*\/\s*\d+(?:\.\d+)?)?|\b\d{2}(?:\.\d+)?%/iu);
    const degreeMatch = line.match(/\b(?:b\.?\s?(?:tech|e|sc|a|com|s)|m\.?\s?(?:tech|e|sc|a|s)|bca|mca|mba|ph\.?\s?d|bachelor(?:'s)?(?:\s+of\s+[a-z\s]+)?|master(?:'s)?(?:\s+of\s+[a-z\s]+)?|diploma)\b/iu);
    const qualification = [degreeMatch?.[0]?.trim(), scoreMatch?.[0]?.trim()].filter(Boolean).join(" · ");
    const institution = line
      .replace(dates, "")
      .replace(/[|,;–—-]+$/u, "")
      .trim() || line;
    entries.push({
      institution,
      qualification,
      dates,
    });
  }
  return entries;
}

function cleanCandidateName(firstLine: string | null): string | null {
  if (!firstLine) return null;
  const pipeSplit = firstLine.split(/\s*[|•]\s*/u)[0] ?? firstLine;
  const cleaned = pipeSplit
    .replace(/(?:[\s|,:–—-]+(?:PROFILE|SUMMARY|RESUME|CV))+\s*$/iu, "")
    .trim();
  return cleaned || null;
}

export function parseResumeProfile(rawInput: string): ParsedProfile {
  const rawText = normalizeText(rawInput);
  const lines = rawText.split(/\r?\n/u).map((line) => line.trim()).filter(Boolean);
  const email = rawText.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/iu)?.[0] ?? null;
  const phone = extractPhone(rawText);
  const links = Array.from(rawText.matchAll(/(?:https?:\/\/|www\.)[^\s)]+/giu), (match) => match[0]);
  const introLines = lines.filter((line) => !line.includes("@") && !/(?:https?:\/\/|www\.)/iu.test(line));
  const firstLine = introLines.find((line) => {
    const digits = line.replace(/\D/gu, "").length;
    return line.length > 1 && digits < 8 && !headings.has(normalizeHeading(line));
  }) ?? null;
  const name = cleanCandidateName(firstLine);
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
  const location = lines.find((line) =>
    /,\s*(?:[A-Z]{2}|India|USA|US|UK|Canada|Singapore|Germany|Australia)\b/iu.test(line) ||
    /\b(?:remote|hybrid|bengaluru|bangalore|chennai|hyderabad|mumbai|pune|delhi|noida|gurgaon)\b/iu.test(line),
  ) ?? null;

  return {
    contact: { name, email, phone, location, links },
    summary,
    skills,
    experience: parseExperience(sections.experience),
    projects: parseProjects(sections.projects),
    education: parseEducation(sections.education),
  };
}
