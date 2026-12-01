import mammoth from "mammoth";
import type { ExtractionBlock, ExtractedPage, ParserTrap } from "../../../shared/types/resume.types.js";
import type { ExtractionResult } from "./pdfExtractor.js";

export async function extractDocx(file: Buffer): Promise<ExtractionResult> {
  const [textResult, htmlResult] = await Promise.all([
    mammoth.extractRawText({ buffer: file }),
    mammoth.convertToHtml({ buffer: file }),
  ]);
  const rawText = textResult.value.replace(/\r\n/g, "\n").trim();
  const html = htmlResult.value;
  const lines = rawText.split("\n").map((line) => line.trim()).filter(Boolean);
  const pageWidth = 612;
  const pageHeight = 792;
  const blocks: ExtractionBlock[] = lines.map((text, index) => ({
    id: `${Math.floor(index / 45) + 1}-${index % 45}`,
    page: Math.floor(index / 45) + 1,
    text,
    x: 54,
    y: 54 + (index % 45) * 16,
    width: Math.min(pageWidth - 108, text.length * 7),
    height: 14,
    fontSize: 11,
    fontName: "DOCX",
    pageWidth,
    pageHeight,
  }));
  const pageCount = Math.max(1, Math.ceil(blocks.length / 45));
  const pages: ExtractedPage[] = Array.from({ length: pageCount }, (_unused, index) => {
    const pageBlocks = blocks.filter((block) => block.page === index + 1);
    return {
      page: index + 1,
      text: pageBlocks.map((block) => block.text).join("\n"),
      blocks: pageBlocks,
      pageWidth,
      pageHeight,
    };
  });
  const parserTraps: ParserTrap[] = [];
  if (rawText.length < 120) {
    parserTraps.push({
      severity: rawText.length < 20 ? "high" : "low",
      type: "low_text",
      page: 1,
      snippet: rawText.slice(0, 100),
      fixAdvice: "Check that the document contains selectable resume text.",
    });
  }
  if (/<table\b/iu.test(html)) {
    parserTraps.push({
      severity: "medium",
      type: "table_layout",
      page: 1,
      snippet: "DOCX contains one or more table-based layouts.",
      fixAdvice: "Replace layout tables with simple paragraphs and headings.",
    });
  }
  if (/<img\b/iu.test(html)) {
    parserTraps.push({
      severity: "low",
      type: "embedded_image",
      page: 1,
      snippet: "Embedded images or icons detected.",
      fixAdvice: "Avoid decorative images and ensure no critical text is embedded in an image.",
    });
  }
  return {
    pageCount,
    rawText,
    pages,
    parserTraps,
    html,
    hasTables: /<table\b/iu.test(html),
    hasImages: /<img\b/iu.test(html),
  };
}

export const extractDocxText = extractDocx;
