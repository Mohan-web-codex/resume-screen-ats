import { lookup } from "node:dns/promises";
import type { LookupAddress, LookupOptions } from "node:dns";
import { request as httpRequest, type IncomingMessage } from "node:http";
import { request as httpsRequest } from "node:https";
import { isIP } from "node:net";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { Document, HeadingLevel, Packer, Paragraph, TextRun } from "docx";
import { load } from "cheerio";
import { z } from "zod";
import type { ResumeDraft, ScanAutofillResponse } from "../../../../shared/types/creator.types.js";
import { MAX_DOCUMENT_UPLOAD_BYTES, MAX_DOCUMENT_UPLOAD_LABEL } from "../../../../shared/uploadLimits.js";
import { generateJson } from "../../config/llm.js";
import { newId } from "../../config/db.js";
import { HttpError } from "../../utils/http.js";
import { extractDocument } from "../../utils/documentExtractor.js";
import { extractCanonicalSkills } from "../../utils/skillTaxonomy.js";
import { ingestResumeBuffer } from "../resumes/resumes.service.js";

const text = z.string().max(8000);
const stringArray = z.array(z.string().max(2000)).max(100);
const idField = z.string().max(100);

export const resumeDraftSchema = z.object({
  personal: z.object({
    fullName: text, headline: text, email: text, phone: text, location: text,
    portfolioUrl: z.string().max(2048),
  }),
  summary: z.string().max(8000),
  skills: z.array(z.object({ category: z.string().max(100), items: stringArray })).max(50),
  experience: z.array(z.object({
    id: idField, role: text, organization: text, location: text, startDate: text,
    endDate: text, current: z.boolean(), bullets: stringArray,
  })).max(50),
  projects: z.array(z.object({
    id: idField, name: text, role: text, techStack: stringArray, link: z.string().max(2048),
    bullets: stringArray,
  })).max(50),
  education: z.array(z.object({
    id: idField, degree: text, institution: text, location: text, startDate: text,
    endDate: text, score: text, coursework: stringArray,
  })).max(50),
  certifications: z.array(z.object({
    id: idField, name: text, issuer: text, date: text, credentialId: text,
  })).max(100),
  achievements: z.array(z.object({
    id: idField, title: text, organizer: text, date: text,
    category: z.enum(["hackathon", "award", "publication", "milestone", "other"]),
    description: text,
  })).max(100),
  activities: z.array(z.object({
    id: idField, role: text, organization: text, dates: text, description: text,
  })).max(100),
});

const suggestedPatchSchema = resumeDraftSchema.partial();
export const scanUrlRequestSchema = z.object({
  url: z.string().trim().url().max(2048).refine((value) => /^https?:\/\//iu.test(value), "Only HTTP and HTTPS URLs are allowed."),
});
export const creatorExportRequestSchema = z.object({
  draft: resumeDraftSchema,
  format: z.enum(["pdf", "docx"]),
});
export const saveAndAnalyzeRequestSchema = z.object({ draft: resumeDraftSchema });
const imageScanResponseSchema = z.object({
  extractedText: z.string(),
  suggestedPatch: suggestedPatchSchema,
  detectedSection: z.string(),
  executionMode: z.enum(["ai", "heuristic"]),
});

function unique(values: string[]): string[] {
  return Array.from(new Set(values.map((value) => value.trim()).filter(Boolean)));
}

function getDetectedSection(source: string): string {
  const lowered = source.toLowerCase();
  const certificate = /certificate|certified|credential|course completion/iu.test(lowered);
  const achievement = /hackathon|winner|award|first place|second place|prize/iu.test(lowered);
  if (certificate && achievement) return "certification+achievement";
  if (achievement) return "achievement";
  if (certificate) return "certification";
  if (/project|built|developed|implemented/iu.test(lowered)) return "project";
  if (/experience|employment|internship|engineer|developer/iu.test(lowered)) return "experience";
  if (/education|university|bachelor|master|degree/iu.test(lowered)) return "education";
  if (/resume|curriculum vitae|professional summary/iu.test(lowered)) return "resume";
  return "unclassified";
}

function heuristicImagePatch(source: string): Partial<ResumeDraft> {
  const lines = source.split(/\r?\n/u).map((line) => line.trim()).filter(Boolean);
  const section = getDetectedSection(source);
  const skills = extractCanonicalSkills(source);
  const patch: Partial<ResumeDraft> = {};
  const email = source.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/iu)?.[0];
  const phone = source.match(/(?:\+\d{1,3}[\s.-]?)?(?:\(?\d{2,5}\)?[\s.-]?)?\d{3,5}(?:[\s.-]\d{3,5}){1,2}/u)?.[0];
  const name = lines.find((line) =>
    line.length < 70 && !/@|https?:|certificate|completion|university|institute/iu.test(line) &&
    !/^(?:certificate|certification|award|hackathon|resume)\b/iu.test(line),
  );
  if (name || email || phone) {
    patch.personal = {
      fullName: name ?? "",
      headline: "",
      email: email ?? "",
      phone: phone ?? "",
      location: "",
      portfolioUrl: "",
    };
  }
  if (skills.length) patch.skills = [{ category: "Technical Skills", items: skills }];
  const title = lines.find((line) => /winner|award|hackathon|first place|second place|prize/iu.test(line)) ??
    lines.find((line) => /certificate|completion|achievement/iu.test(line)) ?? lines[0] ?? "";
  const organization = lines.find((line) =>
    /university|institute|academy|organization|organiser|organizer|association|presented by/iu.test(line),
  ) ?? "";
  const hasCertificate = /certificate|certified|credential|course completion/iu.test(source);
  const hasAchievement = /hackathon|winner|award|first place|second place|prize/iu.test(source);
  if (hasCertificate) {
    patch.certifications = [{
      id: newId(),
      name: lines.find((line) => /certificate|certified|course completion/iu.test(line)) ?? title,
      issuer: organization.replace(/^(?:presented by|issued by|awarded by)\s*/iu, ""),
      date: "",
      credentialId: "",
    }];
  }
  if (hasAchievement) {
    patch.achievements = [{
      id: newId(),
      title,
      organizer: organization.replace(/^(?:presented by|issued by|awarded by)\s*/iu, ""),
      date: source.match(/\b(?:19|20)\d{2}\b/u)?.[0] ?? "",
      category: /hackathon/iu.test(source) ? "hackathon" : /award|winner|prize/iu.test(source) ? "award" : "other",
      description: lines.filter((line) => line !== title && line !== organization && !/certificate of achievement/iu.test(line)).slice(0, 5).join(" "),
    }];
  } else if (section === "project") {
    patch.projects = [{
      id: newId(),
      name: title,
      role: "",
      techStack: skills,
      link: "",
      bullets: lines.filter((line) => line !== title).slice(0, 6),
    }];
  } else if (section === "resume" || section === "experience") {
    const bulletLines = lines.filter((line) => /^[-•*]/u.test(line)).map((line) => line.replace(/^[-•*]\s*/u, ""));
    const summaryLine = lines.find((line) => line.length > 35 && !/@|https?:/iu.test(line));
    if (summaryLine) patch.summary = summaryLine;
    if (bulletLines.length) {
      patch.experience = [{
        id: newId(),
        role: "",
        organization: "",
        location: "",
        startDate: "",
        endDate: "",
        current: false,
        bullets: bulletLines,
      }];
    }
  }
  return patch;
}

const imagePatchSchema = z.object({
  personal: suggestedPatchSchema.shape.personal.optional(),
  summary: z.string().optional(),
  skills: suggestedPatchSchema.shape.skills.optional(),
  experience: suggestedPatchSchema.shape.experience.optional(),
  projects: suggestedPatchSchema.shape.projects.optional(),
  education: suggestedPatchSchema.shape.education.optional(),
  certifications: suggestedPatchSchema.shape.certifications.optional(),
  achievements: suggestedPatchSchema.shape.achievements.optional(),
  activities: suggestedPatchSchema.shape.activities.optional(),
});

export async function scanCreatorImage(file: Express.Multer.File, apiKey?: string): Promise<ScanAutofillResponse> {
  if (file.size === 0 || file.size > MAX_DOCUMENT_UPLOAD_BYTES) {
    throw new HttpError(400, `Upload a non-empty PDF, DOCX, PNG, JPG, JPEG, or WEBP file no larger than ${MAX_DOCUMENT_UPLOAD_LABEL}.`);
  }
  let extractedText: string;
  let image: { data: Buffer; mimeType: string } | undefined;
  try {
    const extraction = await extractDocument(file.buffer, file.originalname, file.mimetype);
    extractedText = extraction.rawText.trim();
    if (extraction.format === "png" || extraction.format === "jpeg" || extraction.format === "webp") {
      image = {
        data: file.buffer,
        mimeType: extraction.format === "png" ? "image/png" : extraction.format === "webp" ? "image/webp" : "image/jpeg",
      };
    }
  } catch (error) {
    const detail = error instanceof Error ? error.message : "The document parser returned an unknown error.";
    throw new HttpError(400, `Unable to scan this file: ${detail}`);
  }
  const heuristic = heuristicImagePatch(extractedText);
  const generated = await generateJson(
    `Map only facts present in this OCR text into the provided resume draft fields. Never invent missing details. Classify awards and hackathon outcomes under achievements, credentials under certifications, and project evidence under projects. Extract canonical-looking skill names only when present. Input text:\n${extractedText.slice(0, 12000)}`,
    imagePatchSchema,
    () => heuristic,
    { apiKey, image },
  );
  const suggestedPatch = generated.data;
  return imageScanResponseSchema.parse({
    extractedText,
    suggestedPatch,
    detectedSection: getDetectedSection(extractedText),
    executionMode: generated.executionMode,
  });
}

function ipv4IsPrivate(address: string): boolean {
  const octets = address.split(".").map(Number);
  if (octets.length !== 4 || octets.some((octet) => !Number.isInteger(octet) || octet < 0 || octet > 255)) return true;
  const [first, second] = octets;
  return first === 0 || first === 10 || first === 127 || first >= 224 ||
    (first === 100 && second >= 64 && second <= 127) ||
    (first === 169 && second === 254) ||
    (first === 172 && second >= 16 && second <= 31) ||
    (first === 192 && second === 168);
}

function ipv6IsPrivate(address: string): boolean {
  const normalized = address.toLowerCase().split("%")[0];
  if (normalized === "::" || normalized === "::1" || normalized.startsWith("fc") ||
    normalized.startsWith("fd") || /^fe[89ab]/u.test(normalized)) return true;
  const mapped = normalized.match(/::ffff:(?:(\d{1,3}(?:\.\d{1,3}){3})|([0-9a-f]{1,4}):([0-9a-f]{1,4}))$/u);
  if (!mapped) return false;
  const mappedIpv4 = mapped[1] ?? (() => {
    const high = Number.parseInt(mapped[2]!, 16);
    const low = Number.parseInt(mapped[3]!, 16);
    return `${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`;
  })();
  return ipv4IsPrivate(mappedIpv4);
}

type ResolvedAddress = { address: string; family: number };
type PinnedLookup = (
  hostname: string,
  options: LookupOptions,
  callback: (error: NodeJS.ErrnoException | null, address: string | LookupAddress[], family?: number) => void,
) => void;

async function validatePublicUrl(value: string): Promise<{ url: URL; addresses: ResolvedAddress[] }> {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new HttpError(400, "Enter a valid public HTTP or HTTPS URL.");
  }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
    throw new HttpError(400, "Only public HTTP and HTTPS URLs without embedded credentials are allowed.");
  }
  const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/gu, "").replace(/\.$/u, "");
  if (!hostname || hostname === "localhost" || hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") || hostname === "metadata.google.internal") {
    throw new HttpError(400, "This host is not allowed for portfolio scanning.");
  }
  const ipVersion = isIP(hostname);
  if (ipVersion === 4 && ipv4IsPrivate(hostname)) throw new HttpError(400, "Private and loopback IP addresses are not allowed.");
  if (ipVersion === 6 && ipv6IsPrivate(hostname)) throw new HttpError(400, "Private and loopback IP addresses are not allowed.");
  let addresses: ResolvedAddress[];
  if (ipVersion === 0) {
    try {
      addresses = (await lookup(hostname, { all: true, verbatim: true }))
        .map(({ address, family }) => ({ address, family }));
    } catch {
      throw new HttpError(400, "The portfolio host could not be resolved.");
    }
    if (!addresses.length || addresses.some(({ address, family }) =>
      family === 4 ? ipv4IsPrivate(address) : ipv6IsPrivate(address),
    )) {
      throw new HttpError(400, "The portfolio URL resolves to a private or non-public address.");
    }
  } else {
    addresses = [{ address: hostname, family: ipVersion }];
  }
  return { url, addresses };
}

function pinnedLookup(addresses: ResolvedAddress[]): PinnedLookup {
  return (_hostname, options, callback) => {
    if (options.all) {
      callback(null, addresses);
      return;
    }
    const family = options.family;
    const address = addresses.find((candidate) => !family || candidate.family === family) ?? addresses[0];
    if (!address) {
      callback(new Error("The portfolio host did not resolve to a usable address."), "", 0);
      return;
    }
    callback(null, address.address, address.family);
  };
}

function requestPortfolioPage(
  url: URL,
  addresses: ResolvedAddress[],
  signal: AbortSignal,
): Promise<IncomingMessage> {
  return new Promise((resolve, reject) => {
    const request = (url.protocol === "https:" ? httpsRequest : httpRequest)(url, {
      method: "GET",
      signal,
      lookup: pinnedLookup(addresses),
      headers: { Accept: "text/html,application/xhtml+xml", "User-Agent": "ResumeCreator/1.0" },
    }, resolve);
    request.once("error", reject);
    request.end();
  });
}

async function readHtmlLimited(response: IncomingMessage, limitBytes: number): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const value of response) {
    const chunk = Buffer.isBuffer(value) ? value : Buffer.from(value);
    size += chunk.byteLength;
    if (size > limitBytes) {
      response.destroy();
      throw new HttpError(413, "Portfolio page is larger than the 2 MB scan limit.");
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

export async function scanCreatorUrl(value: string): Promise<ScanAutofillResponse> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const timedOut = new Promise<never>((_resolve, reject) => {
      controller.signal.addEventListener("abort", () => reject(new HttpError(504, "Portfolio scan timed out after 8 seconds.")), { once: true });
    });
    const { url, addresses } = await Promise.race([validatePublicUrl(value), timedOut]);
    let response: IncomingMessage;
    try {
      response = await requestPortfolioPage(url, addresses, controller.signal);
    } catch (error) {
      if (controller.signal.aborted) throw new HttpError(504, "Portfolio scan timed out after 8 seconds.");
      throw new HttpError(502, `Portfolio page could not be fetched: ${error instanceof Error ? error.message : "network error"}`);
    }
    if (!response.statusCode || response.statusCode < 200 || response.statusCode >= 300) {
      throw new HttpError(502, `Portfolio page returned HTTP ${response.statusCode ?? "unknown"}.`);
    }
    const contentType = response.headers["content-type"] ?? "";
    if (!/text\/html|application\/xhtml\+xml/iu.test(contentType)) {
      throw new HttpError(415, "The supplied URL must return an HTML page.");
    }
    const maximumBytes = 2 * 1024 * 1024;
    const contentLength = Number(response.headers["content-length"]);
    if (Number.isFinite(contentLength) && contentLength > maximumBytes) {
      throw new HttpError(413, "Portfolio page is larger than the 2 MB scan limit.");
    }
    const html = await readHtmlLimited(response, maximumBytes);
    const $ = load(html);
    $("script, style, noscript, nav, footer, header, form, iframe, svg").remove();
    const title = $("title").first().text().trim() || $("h1").first().text().trim();
    const description = $('meta[name="description"]').attr("content")?.trim() ?? "";
    const headings = $("h1, h2, h3").map((_index, element) => $(element).text().trim()).get().filter(Boolean);
    const bodyText = $("body").text().replace(/\s+/gu, " ").trim();
    const combined = unique([title, description, ...headings, bodyText]).join("\n");
    const skills = extractCanonicalSkills(combined);
    const projectTitles = unique($("a, article, [class*='project'], [id*='project']")
      .map((_index, element) => $(element).text().replace(/\s+/gu, " ").trim())
      .get()
      .filter((entry) => entry.length >= 4 && entry.length <= 120)
      .filter((entry) => /project|built|developed|created|launched|application|platform|dashboard/iu.test(entry))
      .slice(0, 12));
    const name = headings[0] ?? "";
    const patch: Partial<ResumeDraft> = {};
    if (name || url.href) {
      patch.personal = { fullName: name, headline: "", email: "", phone: "", location: "", portfolioUrl: url.href };
    }
    if (description) patch.summary = description;
    if (skills.length) patch.skills = [{ category: "Technical Skills", items: skills }];
    if (projectTitles.length) {
      patch.projects = projectTitles.map((projectTitle) => ({
        id: newId(),
        name: projectTitle,
        role: "",
        techStack: skills,
        link: url.href,
        bullets: [],
      }));
    }
    const responseBody = {
      extractedText: combined.slice(0, 16000),
      suggestedPatch: patch,
      detectedSection: projectTitles.length ? "portfolio-projects" : description ? "professional-summary" : "portfolio",
      executionMode: "heuristic",
    };
    return imageScanResponseSchema.parse(responseBody);
  } catch (error) {
    if (error instanceof HttpError) throw error;
    if (controller.signal.aborted) throw new HttpError(504, "Portfolio scan timed out after 8 seconds.");
    throw new HttpError(502, `Portfolio page could not be scanned: ${error instanceof Error ? error.message : "unknown error"}`);
  } finally {
    clearTimeout(timeout);
  }
}

function cleanPdfText(value: string): string {
  return value.normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[–—]/gu, "-")
    .replace(/[“”]/gu, '"')
    .replace(/[‘’]/gu, "'")
    .replace(/[^\x20-\x7E]/gu, "?");
}

function populated(...values: string[]): string {
  return values.map((value) => value.trim()).filter(Boolean).join(" | ");
}

function draftSections(draft: ResumeDraft): { title: string; lines: string[] }[] {
  const skills = draft.skills.flatMap((group) => {
    const items = unique(group.items);
    return items.length ? [`${group.category.trim() ? `${group.category.trim()}: ` : ""}${items.join(", ")}`] : [];
  });
  const experience = draft.experience.flatMap((item) => {
    const lines = [populated(item.role, item.organization, item.location), populated(item.startDate, item.current ? "Present" : item.endDate)];
    lines.push(...item.bullets.filter(Boolean).map((bullet) => `- ${bullet}`));
    return lines.filter(Boolean);
  });
  const projects = draft.projects.flatMap((item) => {
    const lines = [populated(item.name, item.role), populated(item.techStack.join(", "), item.link)];
    lines.push(...item.bullets.filter(Boolean).map((bullet) => `- ${bullet}`));
    return lines.filter(Boolean);
  });
  const education = draft.education.flatMap((item) => [
    populated(item.degree, item.institution, item.location),
    populated(item.startDate, item.endDate, item.score ? `Score: ${item.score}` : ""),
    item.coursework.length ? `Relevant Coursework: ${item.coursework.join(", ")}` : "",
  ].filter(Boolean));
  const certifications = draft.certifications.map((item) => populated(item.name, item.issuer, item.date, item.credentialId ? `Credential ID: ${item.credentialId}` : "")).filter(Boolean);
  const achievements = draft.achievements.map((item) => populated(item.title, item.organizer, item.date, item.description)).filter(Boolean);
  const activities = draft.activities.map((item) => populated(item.role, item.organization, item.dates, item.description)).filter(Boolean);
  return [
    { title: "SUMMARY", lines: draft.summary.trim() ? [draft.summary.trim()] : [] },
    { title: "TECHNICAL SKILLS", lines: skills },
    { title: "WORK EXPERIENCE", lines: experience },
    { title: "PROJECTS", lines: projects },
    { title: "EDUCATION", lines: education },
    { title: "CERTIFICATIONS", lines: certifications },
    { title: "ACHIEVEMENTS", lines: achievements },
    { title: "LEADERSHIP & ACTIVITIES", lines: activities },
  ].filter((section) => section.lines.length > 0);
}

function wrapText(value: string, font: { widthOfTextAtSize: (text: string, size: number) => number }, size: number, maxWidth: number): string[] {
  const words = cleanPdfText(value).split(/\s+/u).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      current = candidate;
      continue;
    }
    if (current) lines.push(current);
    current = "";
    let chunk = "";
    for (const character of word) {
      if (font.widthOfTextAtSize(chunk + character, size) > maxWidth && chunk) {
        lines.push(chunk);
        chunk = character;
      } else {
        chunk += character;
      }
    }
    current = chunk;
  }
  if (current) lines.push(current);
  return lines;
}

export async function createResumePdf(draft: ResumeDraft): Promise<Buffer> {
  const document = await PDFDocument.create();
  document.setTitle(cleanPdfText(draft.personal.fullName ? `${draft.personal.fullName} - Resume` : "Resume"));
  const regular = await document.embedFont(StandardFonts.Helvetica);
  const bold = await document.embedFont(StandardFonts.HelveticaBold);
  const width = 612;
  const height = 792;
  const left = 54;
  const maxWidth = width - left * 2;
  const bottom = 54;
  let page = document.addPage([width, height]);
  let y = height - 58;
  const newPage = () => {
    page = document.addPage([width, height]);
    y = height - 58;
  };
  const drawLine = (line: string, font = regular, size = 9.5, gap = 13) => {
    const lines = wrapText(line, font, size, maxWidth);
    for (const wrapped of lines) {
      if (y - gap < bottom) newPage();
      page.drawText(wrapped, { x: left, y: y - size, size, font, color: rgb(0.08, 0.1, 0.14) });
      y -= gap;
    }
  };
  if (draft.personal.fullName.trim()) drawLine(draft.personal.fullName, bold, 18, 23);
  if (draft.personal.headline.trim()) drawLine(draft.personal.headline, bold, 10.5, 14);
  const contacts = populated(draft.personal.email, draft.personal.phone, draft.personal.location, draft.personal.portfolioUrl);
  if (contacts) drawLine(contacts, regular, 9, 13);
  if (draft.personal.fullName || contacts || draft.personal.headline) y -= 6;
  for (const section of draftSections(draft)) {
    if (y - 19 < bottom) newPage();
    y -= 7;
    drawLine(section.title, bold, 10.5, 15);
    for (const line of section.lines) drawLine(line, line.startsWith("- ") ? regular : regular, 9.5, 13);
  }
  return Buffer.from(await document.save());
}

function docxParagraph(value: string, bold = false): Paragraph {
  return new Paragraph({
    children: [new TextRun({ text: value, bold, size: 20, font: "Arial" })],
    spacing: { after: 100 },
  });
}

export async function createResumeDocx(draft: ResumeDraft): Promise<Buffer> {
  const children: Paragraph[] = [];
  if (draft.personal.fullName.trim()) {
    children.push(new Paragraph({
      children: [new TextRun({ text: draft.personal.fullName, bold: true, size: 36, font: "Arial" })],
      spacing: { after: 120 },
    }));
  }
  if (draft.personal.headline.trim()) children.push(docxParagraph(draft.personal.headline, true));
  const contacts = populated(draft.personal.email, draft.personal.phone, draft.personal.location, draft.personal.portfolioUrl);
  if (contacts) children.push(docxParagraph(contacts));
  for (const section of draftSections(draft)) {
    children.push(new Paragraph({ text: section.title, heading: HeadingLevel.HEADING_2, spacing: { before: 240, after: 100 } }));
    for (const line of section.lines) {
      if (line.startsWith("- ")) {
        children.push(new Paragraph({
          text: line.slice(2),
          bullet: { level: 0 },
          spacing: { after: 80 },
        }));
      } else {
        children.push(docxParagraph(line));
      }
    }
  }
  const document = new Document({
    sections: [{
      properties: {
        page: {
          size: { width: 12240, height: 15840 },
          margin: { top: 1080, right: 1080, bottom: 1080, left: 1080 },
        },
      },
      children,
    }],
  });
  return Packer.toBuffer(document);
}

export async function exportCreatorDraft(draft: ResumeDraft, format: "pdf" | "docx"): Promise<Buffer> {
  return format === "pdf" ? createResumePdf(draft) : createResumeDocx(draft);
}

export async function saveAndAnalyzeDraft(draft: ResumeDraft) {
  const pdf = await createResumePdf(draft);
  const fileName = `${(draft.personal.fullName || "resume").trim().replace(/[^\p{L}\d_-]+/gu, "-").replace(/^-+|-+$/gu, "").slice(0, 80) || "resume"}.pdf`;
  return ingestResumeBuffer(fileName, pdf);
}
