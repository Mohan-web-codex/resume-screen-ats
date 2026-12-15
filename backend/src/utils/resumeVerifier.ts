import { z } from "zod";
import { generateJson, hasGeminiAccess, type JsonImageInput } from "../config/llm.js";
import { HttpError } from "./http.js";

export interface ResumeVerificationResult {
  isResume: boolean;
  confidence: number;
  documentType: string;
  rejectionReason: string;
  signals: {
    hasContactLine: boolean;
    matchedSections: string[];
    lineCount: number;
    wordCount: number;
  };
  executionMode: "ai" | "heuristic";
}

const aiVerificationSchema = z.object({
  isResume: z.boolean(),
  confidence: z.number().min(0).max(1),
  documentType: z.string().min(1).max(80),
  rejectionReason: z.string().max(400),
});

const EMAIL_LINE_REGEX = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/iu;
const PHONE_LINE_REGEX = /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,5}\)?[\s.-]?)?\d{3,5}[\s.-]?\d{3,5}/u;
const PROFILE_LINK_REGEX = /(?:linkedin\.com\/in\/|github\.com\/|gitlab\.com\/|behance\.net\/|dribbble\.com\/|portfolio|https?:\/\/)/iu;

const SECTION_PATTERNS: Array<{ category: string; pattern: RegExp }> = [
  {
    category: "experience",
    pattern: /^(?:work\s+experience|professional\s+experience|experience|employment(?:\s+history)?|work\s+history|career\s+history|internships?|internship\s+experience)$/iu,
  },
  {
    category: "education",
    pattern: /^(?:education|academics|academic\s+background|educational\s+qualifications?|qualifications?|degrees?)$/iu,
  },
  {
    category: "skills",
    pattern: /^(?:skills|technical\s+skills|core\s+competencies|technical\s+competencies|skills\s*&\s*tools|technologies|tech\s+stack|tools\s*&\s*technologies)$/iu,
  },
  {
    category: "projects",
    pattern: /^(?:projects|personal\s+projects|academic\s+projects|key\s+projects|major\s+projects|selected\s+projects|project\s+experience)$/iu,
  },
  {
    category: "summary",
    pattern: /^(?:summary|professional\s+summary|profile\s+summary|career\s+summary|objective|career\s+objective|about\s+me|profile)$/iu,
  },
  {
    category: "certifications",
    pattern: /^(?:certifications|certificates|licenses\s*&\s*certifications|achievements|awards|honors|publications)$/iu,
  },
];

const INLINE_SECTION_HINTS: Array<{ category: string; pattern: RegExp }> = [
  {
    category: "education",
    pattern: /\b(?:bachelor|master|b\.?\s?tech|m\.?\s?tech|b\.?\s?sc|m\.?\s?sc|mba|bca|mca|ph\.?\s?d|university|institute\s+of\s+technology|cgpa|gpa)\b/iu,
  },
  {
    category: "experience",
    pattern: /\b(?:software\s+engineer|developer|intern|analyst|manager|architect|consultant|designer|specialist|coordinator)\b.*\b(?:19|20)\d{2}\b/iu,
  },
  {
    category: "skills",
    pattern: /\b(?:skills|technologies|languages|frameworks|tools)\s*[:\-]/iu,
  },
];

const INVOICE_SIGNALS = [
  /\binvoice\s*(?:#|no\.?|number|date)?\b/iu,
  /\bbill\s+to\b/iu,
  /\bship\s+to\b/iu,
  /\bsubtotal\b/iu,
  /\b(?:grand\s+total|total\s+due|amount\s+due|balance\s+due)\b/iu,
  /\b(?:tax\s+rate|gstin?|vat\s+no|sales\s+tax)\b/iu,
  /\bpayment\s+terms\b/iu,
  /\border\s*(?:#|number)\b/iu,
];

const CERTIFICATE_ONLY_SIGNALS = [
  /\bcertificate\s+of\s+(?:completion|achievement|participation|appreciation|excellence)\b/iu,
  /\bthis\s+is\s+to\s+certify\s+that\b/iu,
  /\bhereby\s+certif(?:y|ies)\b/iu,
  /\bhas\s+successfully\s+completed\s+the\s+course\b/iu,
  /\bawarded\s+to\b/iu,
];

const TEXTBOOK_OR_ESSAY_SIGNALS = [
  /\btable\s+of\s+contents\b/iu,
  /\bchapter\s+(?:1|2|one|two|i|ii)\b/iu,
  /\bbibliography\b/iu,
  /\blorem\s+ipsum\b/iu,
  /\bisbn\s*[:\-]?\s*\d/iu,
];

function normalizeLineForHeading(line: string): string {
  return line
    .replace(/^[\s•●▪◦*-]+/u, "")
    .replace(/^\d{1,2}\s*[.)-]\s*/u, "")
    .replace(/[:：|]+$/u, "")
    .replace(/\s+/gu, " ")
    .trim();
}

function countMatches(text: string, patterns: RegExp[]): number {
  return patterns.reduce((count, pattern) => count + (pattern.test(text) ? 1 : 0), 0);
}

function isCodeOrLogLine(line: string): boolean {
  return /^(?:import\s+.+\s+from\s+|export\s+(?:default|const|function|class|type|interface)\s+|const\s+\w+\s*=|let\s+\w+\s*=|function\s+\w+\s*\(|class\s+\w+\s*[{]|[{}\[\]];?$|\/\/|\/\*|\[\d{4}-\d{2}-\d{2}|(?:INFO|DEBUG|WARN|ERROR)\s+[:\[])/u.test(line);
}

function isJsonOrCodeDump(lines: string[], rawText: string): boolean {
  if (lines.length < 4) return false;
  const codeLines = lines.filter(isCodeOrLogLine).length;
  const braceCount = (rawText.match(/[{};]/gu) ?? []).length;
  const ratio = codeLines / lines.length;
  return ratio >= 0.35 || (braceCount >= 18 && braceCount / Math.max(1, rawText.length) > 0.03);
}

function evaluateDeterministicLines(
  rawText: string,
  pageCount: number,
): Omit<ResumeVerificationResult, "executionMode"> {
  const normalized = rawText.replace(/\r\n/gu, "\n").trim();
  const lines = normalized.split("\n").map((line) => line.trim()).filter(Boolean);
  const words = normalized.split(/\s+/u).filter(Boolean);
  const lineCount = lines.length;
  const wordCount = words.length;

  const baseSignals = {
    hasContactLine: false,
    matchedSections: [] as string[],
    lineCount,
    wordCount,
  };

  if (normalized.length < 120 || wordCount < 20 || lineCount < 5) {
    return {
      isResume: false,
      confidence: 0.95,
      documentType: "insufficient_text",
      rejectionReason: "This file does not contain enough readable resume text. Upload a complete PDF, DOCX, or clear resume image.",
      signals: baseSignals,
    };
  }

  if (normalized.length > 120_000 || pageCount > 20 || lineCount > 2_500) {
    return {
      isResume: false,
      confidence: 0.92,
      documentType: "oversized_non_resume",
      rejectionReason: "This document is too long to be a resume. Upload a concise 1–5 page resume instead of a multi-chapter document.",
      signals: baseSignals,
    };
  }

  if (isJsonOrCodeDump(lines, normalized)) {
    return {
      isResume: false,
      confidence: 0.96,
      documentType: "code_or_log_dump",
      rejectionReason: "This file appears to be source code, JSON, or log output rather than a resume.",
      signals: baseSignals,
    };
  }

  let hasEmail = false;
  let hasPhone = false;
  let hasProfileLink = false;
  const matchedSections = new Set<string>();

  for (const line of lines) {
    if (EMAIL_LINE_REGEX.test(line)) hasEmail = true;
    const phoneMatch = line.match(PHONE_LINE_REGEX);
    if (phoneMatch) {
      const digits = phoneMatch[0].replace(/\D/gu, "");
      if (digits.length >= 10 && digits.length <= 15 && !/^(?:19|20)\d{2}/.test(digits)) {
        hasPhone = true;
      }
    }
    if (PROFILE_LINK_REGEX.test(line)) hasProfileLink = true;

    const headingCandidate = normalizeLineForHeading(line);
    if (headingCandidate.length > 0 && headingCandidate.length <= 48) {
      for (const { category, pattern } of SECTION_PATTERNS) {
        if (pattern.test(headingCandidate)) {
          matchedSections.add(category);
        }
      }
    }

    for (const { category, pattern } of INLINE_SECTION_HINTS) {
      if (pattern.test(line)) {
        matchedSections.add(category);
      }
    }
  }

  const hasContactLine = hasEmail || hasPhone || hasProfileLink;
  const sections = Array.from(matchedSections);
  const signals = {
    hasContactLine,
    matchedSections: sections,
    lineCount,
    wordCount,
  };

  if (countMatches(normalized, INVOICE_SIGNALS) >= 2 && sections.length < 2) {
    return {
      isResume: false,
      confidence: 0.96,
      documentType: "invoice_or_receipt",
      rejectionReason: "This document looks like an invoice, receipt, or billing statement rather than a resume.",
      signals,
    };
  }

  if (countMatches(normalized, CERTIFICATE_ONLY_SIGNALS) >= 1 && sections.filter((s) => s !== "certifications").length === 0) {
    return {
      isResume: false,
      confidence: 0.93,
      documentType: "certificate_only",
      rejectionReason: "This file appears to be a standalone certificate rather than a full resume with experience, skills, or education.",
      signals,
    };
  }

  if (countMatches(normalized, TEXTBOOK_OR_ESSAY_SIGNALS) >= 2 && sections.length < 2) {
    return {
      isResume: false,
      confidence: 0.9,
      documentType: "book_or_article",
      rejectionReason: "This document looks like a book, article, or academic paper rather than a resume.",
      signals,
    };
  }

  const hasCoreSection = sections.some((s) => s === "experience" || s === "education" || s === "skills" || s === "projects");
  if (!hasContactLine && sections.length < 2) {
    return {
      isResume: false,
      confidence: 0.9,
      documentType: "unrecognized_document",
      rejectionReason: "Could not verify this file as a resume. A valid resume needs contact details (email, phone, or profile link) and standard sections like Experience, Education, or Skills.",
      signals,
    };
  }

  if (!hasCoreSection || sections.length < 2) {
    return {
      isResume: false,
      confidence: 0.85,
      documentType: "missing_resume_sections",
      rejectionReason: "This document is missing standard resume sections (such as Experience, Education, Projects, or Skills). Please upload a complete resume.",
      signals,
    };
  }

  const confidence = Math.min(0.98, 0.62 + (hasContactLine ? 0.16 : 0) + sections.length * 0.07);
  return {
    isResume: true,
    confidence,
    documentType: "resume",
    rejectionReason: "",
    signals,
  };
}

/**
 * Verifies line-by-line and (when configured) via structured Gemini output that an
 * uploaded document is a genuine resume before persisting or auto-filling profile data.
 */
export async function verifyResumeDocument(
  rawText: string,
  options: { pageCount?: number; apiKey?: string; image?: JsonImageInput } = {},
): Promise<ResumeVerificationResult> {
  const heuristic = evaluateDeterministicLines(rawText, options.pageCount ?? 1);
  if (!heuristic.isResume) {
    return { ...heuristic, executionMode: "heuristic" };
  }

  if (!hasGeminiAccess(options.apiKey)) {
    return { ...heuristic, executionMode: "heuristic" };
  }

  const snippet = rawText.trim().slice(0, 10_000);
  const aiResult = await generateJson(
    `Classify whether the following document is a genuine candidate resume/CV. Reject invoices, receipts, standalone certificates, textbooks, essays, source code, or random screenshots. Return JSON with: isResume (boolean), confidence (0 to 1), documentType (short snake_case label), and rejectionReason (concise 1-sentence user-facing explanation if isResume is false, or empty string if true).\n\nDocument text:\n${snippet}`,
    aiVerificationSchema,
    () => ({
      isResume: heuristic.isResume,
      confidence: heuristic.confidence,
      documentType: heuristic.documentType,
      rejectionReason: heuristic.rejectionReason,
    }),
    { apiKey: options.apiKey, image: options.image },
  );

  if (!aiResult.data.isResume || aiResult.data.confidence < 0.6) {
    return {
      isResume: false,
      confidence: aiResult.data.confidence,
      documentType: aiResult.data.documentType,
      rejectionReason: aiResult.data.rejectionReason.trim() ||
        "This document could not be verified as a genuine resume. Please upload a standard resume or CV.",
      signals: heuristic.signals,
      executionMode: aiResult.executionMode,
    };
  }

  return {
    isResume: true,
    confidence: Math.max(heuristic.confidence, aiResult.data.confidence),
    documentType: aiResult.data.documentType,
    rejectionReason: "",
    signals: heuristic.signals,
    executionMode: aiResult.executionMode,
  };
}

export async function assertValidResumeDocument(
  rawText: string,
  options: { pageCount?: number; apiKey?: string; image?: JsonImageInput } = {},
): Promise<ResumeVerificationResult> {
  const result = await verifyResumeDocument(rawText, options);
  if (!result.isResume) {
    throw new HttpError(422, result.rejectionReason, "INVALID_RESUME_DOCUMENT");
  }
  return result;
}
