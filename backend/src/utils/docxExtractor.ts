import mammoth from "mammoth";
import { inflateRawSync } from "node:zlib";
import type { ExtractionBlock, ExtractedPage, ParserTrap } from "../../../shared/types/resume.types.js";
import { HttpError } from "./http.js";
import type { ExtractionResult } from "./pdfExtractor.js";

function isOle2LegacyDoc(buffer: Buffer): boolean {
  return buffer.length >= 4 && buffer[0] === 0xd0 && buffer[1] === 0xcf && buffer[2] === 0x11 && buffer[3] === 0xe0;
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/gu, "&")
    .replace(/&lt;/gu, "<")
    .replace(/&gt;/gu, ">")
    .replace(/&quot;/gu, "\"")
    .replace(/&apos;/gu, "'")
    .replace(/&#(\d+);/gu, (_m, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-fA-F]+);/gu, (_m, hex: string) => String.fromCodePoint(parseInt(hex, 16)));
}

function extractTextFromWordXml(xml: string): string[] {
  const withBreaks = xml
    .replace(/<\/w:p>/gu, "\n")
    .replace(/<w:br\b[^>]*\/>/gu, "\n")
    .replace(/<w:tab\b[^>]*\/>/gu, " ");

  const lines: string[] = [];
  for (const rawParagraph of withBreaks.split(/\r?\n/u)) {
    const runs = Array.from(rawParagraph.matchAll(/<w:t(?:\s+[^>]*)?>([\s\S]*?)<\/w:t>/gu), (match) =>
      decodeXmlEntities(match[1]),
    );
    const joined = runs.join("").replace(/\s+/gu, " ").trim();
    if (joined) lines.push(joined);
  }
  return lines;
}

function readZipEntries(buffer: Buffer, predicate: (name: string) => boolean): Map<string, string> {
  const entries = new Map<string, string>();
  // Locate End of Central Directory (0x06054b50)
  let eocdOffset = -1;
  const minOffset = Math.max(0, buffer.length - 65557);
  for (let offset = buffer.length - 22; offset >= minOffset; offset -= 1) {
    if (buffer.readUInt32LE(offset) === 0x06054b50) {
      eocdOffset = offset;
      break;
    }
  }
  if (eocdOffset < 0) return entries;

  const centralDirSize = buffer.readUInt32LE(eocdOffset + 12);
  const centralDirOffset = buffer.readUInt32LE(eocdOffset + 16);
  let cursor = centralDirOffset;
  const centralDirEnd = Math.min(buffer.length, centralDirOffset + centralDirSize);

  while (cursor + 46 <= centralDirEnd && buffer.readUInt32LE(cursor) === 0x02014b50) {
    const compressionMethod = buffer.readUInt16LE(cursor + 10);
    const compressedSize = buffer.readUInt32LE(cursor + 20);
    const fileNameLen = buffer.readUInt16LE(cursor + 28);
    const extraLen = buffer.readUInt16LE(cursor + 30);
    const commentLen = buffer.readUInt16LE(cursor + 32);
    const localHeaderOffset = buffer.readUInt32LE(cursor + 42);
    const fileName = buffer.toString("utf8", cursor + 46, cursor + 46 + fileNameLen);
    cursor += 46 + fileNameLen + extraLen + commentLen;

    if (!predicate(fileName)) continue;
    if (localHeaderOffset + 30 > buffer.length || buffer.readUInt32LE(localHeaderOffset) !== 0x04034b50) {
      continue;
    }
    const localNameLen = buffer.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = buffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > buffer.length) continue;

    const compressedSlice = buffer.subarray(dataStart, dataEnd);
    try {
      const content = compressionMethod === 0
        ? compressedSlice
        : compressionMethod === 8
          ? inflateRawSync(compressedSlice)
          : null;
      if (content) entries.set(fileName, content.toString("utf8"));
    } catch {
      // Ignore corrupt secondary XML entries and fall back to mammoth
    }
  }

  return entries;
}

/**
 * Extracts Word header, footer, and `<w:txbxContent>` textbox lines directly from
 * the `.docx` ZIP archive because `mammoth.extractRawText()` omits those regions.
 */
function extractXmlSupplementalLines(file: Buffer): {
  headerLines: string[];
  textboxLines: string[];
  footerLines: string[];
} {
  const xmlFiles = readZipEntries(file, (name) =>
    /^word\/(?:header\d*|footer\d*|document)\.xml$/iu.test(name),
  );
  const headerLines: string[] = [];
  const textboxLines: string[] = [];
  const footerLines: string[] = [];

  for (const [name, xml] of Array.from(xmlFiles.entries()).sort(([a], [b]) => a.localeCompare(b))) {
    if (/^word\/header/iu.test(name)) {
      headerLines.push(...extractTextFromWordXml(xml));
    } else if (/^word\/footer/iu.test(name)) {
      footerLines.push(...extractTextFromWordXml(xml));
    } else if (/^word\/document\.xml$/iu.test(name)) {
      const textboxMatches = xml.matchAll(/<w:txbxContent\b[^>]*>([\s\S]*?)<\/w:txbxContent>/gu);
      for (const match of textboxMatches) {
        textboxLines.push(...extractTextFromWordXml(match[1]));
      }
    }
  }

  return { headerLines, textboxLines, footerLines };
}

export async function extractDocx(file: Buffer): Promise<ExtractionResult> {
  if (isOle2LegacyDoc(file)) {
    throw new HttpError(422, "Legacy .doc format detected. Please save or export the file as .docx or .pdf and upload again.");
  }

  const [textResult, htmlResult] = await Promise.all([
    mammoth.extractRawText({ buffer: file }),
    mammoth.convertToHtml({ buffer: file }),
  ]);

  const mammothLines = textResult.value
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  const { headerLines, textboxLines, footerLines } = extractXmlSupplementalLines(file);
  const seen = new Set<string>();
  const orderedLines: string[] = [];

  const appendUnique = (items: string[]) => {
    for (const item of items) {
      const normalized = item.replace(/\s+/gu, " ").trim();
      const key = normalized.toLowerCase();
      if (!normalized || seen.has(key)) continue;
      seen.add(key);
      orderedLines.push(normalized);
    }
  };

  // Preserve headers first (contact info), then mammoth body, textboxes, then footers
  appendUnique(headerLines);
  appendUnique(mammothLines);
  appendUnique(textboxLines);
  appendUnique(footerLines);

  const rawText = orderedLines.join("\n").trim();
  const html = htmlResult.value;
  const pageWidth = 612;
  const pageHeight = 792;
  const blocks: ExtractionBlock[] = orderedLines.map((text, index) => ({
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
  if (headerLines.length > 0 || footerLines.length > 0) {
    parserTraps.push({
      severity: "low",
      type: "header_footer",
      page: 1,
      snippet: [...headerLines, ...footerLines].slice(0, 2).join(" ").slice(0, 100),
      fixAdvice: "Keep name, email, and phone in the main document body instead of Word headers or footers.",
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
