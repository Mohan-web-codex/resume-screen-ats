import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { z } from "zod";
import type { ExtractionBlock, ExtractedPage, ParserTrap } from "../../../shared/types/resume.types.js";
import { generateJson, hasGeminiAccess } from "../config/llm.js";
import { HttpError } from "./http.js";

export interface ExtractionResult {
  pageCount: number;
  rawText: string;
  pages: ExtractedPage[];
  parserTraps: ParserTrap[];
  html: string;
  hasTables: boolean;
  hasImages: boolean;
}

const sparseTextSchema = z.object({
  text: z.string(),
});

/**
 * Detects scanned, image-only, or glyph-corrupted PDF text that warrants
 * multimodal Gemini extraction when an API key is available.
 */
export function isSparseOrCorruptedText(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return true;
  const meaningfulChars = (trimmed.match(/[A-Za-z0-9]/gu) ?? []).length;
  if (meaningfulChars < 120) return true;
  const corruptedChars = (trimmed.match(/[\uFFFD\uE000-\uF8FF]/gu) ?? []).length;
  return corruptedChars / Math.max(1, trimmed.length) > 0.35;
}

function findPdfTraps(pages: ExtractedPage[], usedMultimodalOcr = false): ParserTrap[] {
  const traps: ParserTrap[] = [];
  for (const page of pages) {
    const text = page.text.trim();
    if (text.length < 20) {
      traps.push({
        severity: text.length === 0 ? "high" : "medium",
        type: text.length === 0 ? "scanned_page" : "low_text",
        page: page.page,
        snippet: text.slice(0, 100),
        fixAdvice: "Use a text-based PDF or run OCR before uploading.",
      });
    } else if (text.length < 120) {
      traps.push({
        severity: "low",
        type: "low_text",
        page: page.page,
        snippet: text.slice(0, 100),
        fixAdvice: "Check that all resume text is selectable and not embedded as an image.",
      });
    }

    if (hasRepeatedColumnAlignment(page)) {
      traps.push({
        severity: "medium",
        type: "column_collision",
        page: page.page,
        snippet: "Text appears in multiple columns at the same vertical position.",
        fixAdvice: "Use a single-column layout so ATS readers preserve reading order.",
      });
    }

    const marginBlocks = page.blocks.filter((block) =>
      block.y < page.pageHeight * 0.06 || block.y + block.height > page.pageHeight * 0.94,
    );
    if (marginBlocks.length > 0) {
      traps.push({
        severity: "low",
        type: "header_footer",
        page: page.page,
        snippet: marginBlocks.slice(0, 2).map((block) => block.text).join(" ").slice(0, 100),
        fixAdvice: "Move important contact details and content away from the top and bottom page margins.",
      });
    }

    const iconMatch = text.match(/[\uE000-\uF8FF]/u);
    if (iconMatch) {
      traps.push({
        severity: "medium",
        type: "icon_character",
        page: page.page,
        snippet: iconMatch[0],
        fixAdvice: "Replace decorative icons with plain-text labels.",
      });
    }
  }

  if (usedMultimodalOcr) {
    traps.push({
      severity: "medium",
      type: "image_only_resume",
      page: 1,
      snippet: pages[0]?.text.slice(0, 100) ?? "",
      fixAdvice: "This PDF appears scanned or exported as flattened graphics. Export a text-selectable PDF or DOCX for stronger ATS parsing.",
    });
  }

  return traps;
}

function isDateLine(text: string): boolean {
  const cleaned = text
    .replace(/\b(?:0?[1-9]|1[0-2])\/(?:19|20)?\d{2}\b/giu, "")
    .replace(/\b(?:19|20)\d{2}\b/gu, "")
    .replace(/\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/giu, "")
    .replace(/\b(?:present|current|now|to)\b/giu, "")
    .replace(/[\s–—.,/-]+/gu, "")
    .trim();
  return cleaned.length === 0;
}

function hasRepeatedColumnAlignment(page: ExtractedPage): boolean {
  const bands: { y: number; blocks: ExtractionBlock[] }[] = [];
  const bodyBlocks = page.blocks.filter((block) =>
    block.y > page.pageHeight * 0.06 && block.y < page.pageHeight * 0.94,
  );
  for (const block of bodyBlocks) {
    const band = bands.find((candidate) =>
      Math.abs(candidate.y - block.y) <= Math.max(4, block.fontSize * 0.35),
    );
    if (band) band.blocks.push(block);
    else bands.push({ y: block.y, blocks: [block] });
  }
  const alignedRows = bands.flatMap((band) => {
    const left = band.blocks.filter((block) => block.x < page.pageWidth * 0.42);
    const right = band.blocks.filter((block) => block.x > page.pageWidth * 0.58);
    const leftText = left.map((block) => block.text).join(" ").trim();
    const rightText = right.map((block) => block.text).join(" ").trim();
    if (!leftText || !rightText || isDateLine(leftText) || isDateLine(rightText)) return [];
    return [{
      leftX: Math.min(...left.map((block) => block.x)) / page.pageWidth,
      rightX: Math.min(...right.map((block) => block.x)) / page.pageWidth,
    }];
  });
  if (alignedRows.length < 4) return false;
  const leftPositions = alignedRows.map((row) => row.leftX);
  const rightPositions = alignedRows.map((row) => row.rightX);
  const gutterPositions = alignedRows.map((row) => row.rightX - row.leftX);
  const average = (positions: number[]) => positions.reduce((sum, position) => sum + position, 0) / positions.length;
  const deviation = (positions: number[]) => {
    const mean = average(positions);
    return Math.sqrt(positions.reduce((sum, position) => sum + (position - mean) ** 2, 0) / positions.length);
  };
  return average(rightPositions) - average(leftPositions) >= 0.18 &&
    deviation(leftPositions) <= 0.12 &&
    deviation(rightPositions) <= 0.12 &&
    deviation(gutterPositions) <= 0.08;
}

function blocksToLines(blocks: ExtractionBlock[]): string[] {
  const ordered = blocks.slice().sort((a, b) => a.y - b.y || a.x - b.x);
  const lines: ExtractionBlock[][] = [];
  for (const block of ordered) {
    const currentLine = lines[lines.length - 1];
    const tolerance = Math.max(4, (currentLine?.[0]?.fontSize || block.fontSize || 10) * 0.35);
    if (currentLine && Math.abs(currentLine[0].y - block.y) <= tolerance) {
      currentLine.push(block);
    } else {
      lines.push([block]);
    }
  }
  return lines
    .map((line) => line.sort((a, b) => a.x - b.x).map((block) => block.text).join(" ").replace(/\s+/gu, " ").trim())
    .filter(Boolean);
}

function reconstructPageText(blocks: ExtractionBlock[], pageWidth: number, pageHeight: number): string {
  const ordered = blocks.slice().sort((a, b) => a.y - b.y || a.x - b.x);
  const candidatePage: ExtractedPage = {
    page: 1,
    text: "",
    blocks: ordered,
    pageWidth,
    pageHeight,
  };
  if (!hasRepeatedColumnAlignment(candidatePage)) {
    return blocksToLines(ordered).join("\n");
  }

  const splitX = pageWidth * 0.48;
  const topHeader = ordered.filter((block) => block.y <= pageHeight * 0.06);
  const bottomFooter = ordered.filter((block) => block.y >= pageHeight * 0.94);
  const body = ordered.filter((block) => block.y > pageHeight * 0.06 && block.y < pageHeight * 0.94);

  const leftCol = body.filter((block) => block.x + Math.min(block.width, pageWidth * 0.4) * 0.35 < splitX);
  const rightCol = body.filter((block) => block.x + Math.min(block.width, pageWidth * 0.4) * 0.35 >= splitX);

  return [
    ...blocksToLines(topHeader),
    ...blocksToLines(leftCol),
    ...blocksToLines(rightCol),
    ...blocksToLines(bottomFooter),
  ].join("\n");
}

export async function extractPdf(file: Buffer, options: { apiKey?: string } = {}): Promise<ExtractionResult> {
  let document;
  try {
    document = await getDocument({
      data: new Uint8Array(file),
      useSystemFonts: true,
      verbosity: 0,
    }).promise;
  } catch {
    throw new HttpError(422, "This PDF is password-protected or corrupted. Export an unlocked PDF and try again.");
  }

  const pages: ExtractedPage[] = [];
  try {
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber);
      const viewport = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      const blocks: ExtractionBlock[] = content.items.flatMap((item, index) => {
        if (!("str" in item) || !item.str.trim()) return [];
        const transform = item.transform;
        const fontSize = Math.hypot(transform[2], transform[3]) || item.height || 0;
        return [{
          id: `${pageNumber}-${index}`,
          page: pageNumber,
          text: item.str,
          x: transform[4],
          y: viewport.height - transform[5],
          width: item.width,
          height: item.height,
          fontSize,
          fontName: item.fontName,
          pageWidth: viewport.width,
          pageHeight: viewport.height,
        }];
      });
      const orderedBlocks = blocks.slice().sort((a, b) => a.y - b.y || a.x - b.x);
      const text = reconstructPageText(orderedBlocks, viewport.width, viewport.height);
      pages.push({ page: pageNumber, text, blocks: orderedBlocks, pageWidth: viewport.width, pageHeight: viewport.height });
    }
  } catch {
    throw new HttpError(422, "This PDF is password-protected or corrupted. Export an unlocked PDF and try again.");
  }

  let rawText = pages.map((page) => page.text).join("\n\n");
  let usedMultimodalOcr = false;

  if (isSparseOrCorruptedText(rawText) && hasGeminiAccess(options.apiKey)) {
    const geminiExtraction = await generateJson(
      "Extract all readable resume text from this PDF faithfully in reading order. Preserve headings, contact details, dates, bullet points, and education scores verbatim without inventing anything. Return JSON matching {\"text\": \"...\"}.",
      sparseTextSchema,
      () => ({ text: "" }),
      {
        apiKey: options.apiKey,
        image: { data: file, mimeType: "application/pdf" },
      },
    );
    const extracted = geminiExtraction.data.text.trim();
    if (extracted.length >= 40) {
      usedMultimodalOcr = true;
      rawText = extracted;
      if (pages[0]) {
        pages[0] = { ...pages[0], text: extracted };
      }
    }
  }

  return {
    pageCount: document.numPages,
    rawText,
    pages,
    parserTraps: findPdfTraps(pages, usedMultimodalOcr),
    html: "",
    hasTables: false,
    hasImages: usedMultimodalOcr || pages.some((page) => page.text.trim().length === 0),
  };
}

export const extractPdfText = extractPdf;
