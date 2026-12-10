import { createHash } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createWorker } from "tesseract.js";
import { MAX_DOCUMENT_UPLOAD_BYTES, MAX_DOCUMENT_UPLOAD_LABEL } from "../../../shared/uploadLimits.js";
import type { ExtractionBlock, ParserTrap } from "../../../shared/types/resume.types.js";
import { extractDocx } from "./docxExtractor.js";
import { HttpError } from "./http.js";
import { extractPdf, type ExtractionResult } from "./pdfExtractor.js";

export type SupportedDocumentFormat = "pdf" | "docx" | "png" | "jpeg" | "webp";

export interface DocumentExtractionResult extends ExtractionResult {
  format: SupportedDocumentFormat;
}

const maxCacheEntries = 25;
const ocrIdleMs = 25_000;
const ocrCachePath = path.join(tmpdir(), "resume-screen-ats-tesseract");
const extractionCache = new Map<string, Promise<DocumentExtractionResult>>();
type OcrWorker = Awaited<ReturnType<typeof createWorker>>;
let ocrWorkerPromise: Promise<OcrWorker> | null = null;
let ocrIdleTimer: NodeJS.Timeout | undefined;
let ocrQueue: Promise<void> = Promise.resolve();

function isOle2LegacyDoc(buffer: Buffer): boolean {
  return buffer.length >= 4 && buffer[0] === 0xd0 && buffer[1] === 0xcf && buffer[2] === 0x11 && buffer[3] === 0xe0;
}

function formatForExtension(fileName: string): SupportedDocumentFormat | null {
  const extension = fileName.toLowerCase().split(".").pop();
  if (extension === "pdf" || extension === "docx" || extension === "png" || extension === "webp") return extension;
  if (extension === "jpg" || extension === "jpeg") return "jpeg";
  return null;
}

function formatForSignature(buffer: Buffer): SupportedDocumentFormat | null {
  if (buffer.subarray(0, 5).toString("ascii") === "%PDF-") return "pdf";
  if (buffer.subarray(0, 2).toString("ascii") === "PK") return "docx";
  if (buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "png";
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "jpeg";
  if (buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP") return "webp";
  return null;
}

function mimeMatches(format: SupportedDocumentFormat, mimeType: string): boolean {
  const normalized = mimeType.toLowerCase().split(";")[0]?.trim();
  if (!normalized || normalized === "application/octet-stream") return true;
  const accepted: Record<SupportedDocumentFormat, string[]> = {
    pdf: ["application/pdf"],
    docx: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/zip"],
    png: ["image/png"],
    jpeg: ["image/jpeg", "image/jpg"],
    webp: ["image/webp"],
  };
  return accepted[format].includes(normalized);
}

export function detectDocumentFormat(
  buffer: Buffer,
  fileName: string,
  mimeType = "application/octet-stream",
): SupportedDocumentFormat | null {
  const extensionFormat = formatForExtension(fileName);
  const signatureFormat = formatForSignature(buffer);
  if (!extensionFormat || extensionFormat !== signatureFormat || !mimeMatches(signatureFormat, mimeType)) return null;
  return signatureFormat;
}

async function getOcrWorker(): Promise<OcrWorker> {
  if (!ocrWorkerPromise) {
    ocrWorkerPromise = (async () => {
      await mkdir(ocrCachePath, { recursive: true });
      return createWorker("eng", 1, { cachePath: ocrCachePath });
    })().catch((error: unknown) => {
      ocrWorkerPromise = null;
      throw error;
    });
  }
  return ocrWorkerPromise;
}

function scheduleOcrCleanup(): void {
  if (ocrIdleTimer) clearTimeout(ocrIdleTimer);
  ocrIdleTimer = setTimeout(() => {
    const workerPromise = ocrWorkerPromise;
    ocrWorkerPromise = null;
    ocrIdleTimer = undefined;
    if (workerPromise) void workerPromise.then((worker) => worker.terminate()).catch(() => {
      console.error("Unable to clean up the idle OCR worker.");
    });
  }, ocrIdleMs);
  ocrIdleTimer.unref();
}

/**
 * Downscales oversized images (>1800px wide) and normalizes grayscale contrast
 * before Tesseract OCR to keep peak memory bounded on 512 MB Render instances.
 */
async function preprocessImageForOcr(buffer: Buffer): Promise<Buffer> {
  try {
    const { default: sharp } = await import("sharp");
    const metadata = await sharp(buffer).metadata();
    const pipeline = sharp(buffer);
    if (metadata.width && metadata.width > 1800) {
      pipeline.resize({ width: 1800, withoutEnlargement: true });
    }
    return await pipeline.grayscale().normalize().png().toBuffer();
  } catch {
    return buffer;
  }
}

async function recognizeImage(buffer: Buffer): Promise<string> {
  const operation = ocrQueue.then(async () => {
    if (ocrIdleTimer) clearTimeout(ocrIdleTimer);
    ocrIdleTimer = undefined;
    const preparedBuffer = await preprocessImageForOcr(buffer);
    const worker = await getOcrWorker();
    try {
      return (await worker.recognize(preparedBuffer)).data.text.trim();
    } finally {
      scheduleOcrCleanup();
    }
  });
  ocrQueue = operation.then(() => undefined, () => undefined);
  return operation;
}

function imageExtraction(text: string): ExtractionResult {
  const pageWidth = 612;
  const pageHeight = 792;
  const lines = text.split(/\r?\n/u).map((line) => line.trim()).filter(Boolean);
  const blocks: ExtractionBlock[] = lines.map((line, index) => ({
    id: `1-${index}`,
    page: 1,
    text: line,
    x: 54,
    y: 54 + index * 16,
    width: Math.min(pageWidth - 108, line.length * 7),
    height: 14,
    fontSize: 11,
    fontName: "OCR",
    pageWidth,
    pageHeight,
  }));
  const parserTraps: ParserTrap[] = [];
  if (text.trim().length < 20) {
    parserTraps.push({
      severity: text.trim().length === 0 ? "high" : "medium",
      type: "scanned_page",
      page: 1,
      snippet: text.trim().slice(0, 100),
      fixAdvice: "Use a higher-resolution image or upload a text-based PDF/DOCX for more reliable ATS parsing.",
    });
  }
  const page = { page: 1, text, blocks, pageWidth, pageHeight };
  return {
    pageCount: 1,
    rawText: text,
    pages: [page],
    parserTraps,
    html: "",
    hasTables: false,
    hasImages: true,
  };
}

async function extractUncached(
  buffer: Buffer,
  format: SupportedDocumentFormat,
  apiKey?: string,
): Promise<DocumentExtractionResult> {
  if (format === "pdf") return { ...(await extractPdf(buffer, { apiKey })), format };
  if (format === "docx") return { ...(await extractDocx(buffer)), format };
  return { ...imageExtraction(await recognizeImage(buffer)), format };
}

export async function extractDocument(
  buffer: Buffer,
  fileName: string,
  mimeType = "application/octet-stream",
  apiKey?: string,
): Promise<DocumentExtractionResult> {
  if (buffer.length === 0 || buffer.length > MAX_DOCUMENT_UPLOAD_BYTES) {
    throw new HttpError(400, `Upload a non-empty document no larger than ${MAX_DOCUMENT_UPLOAD_LABEL}.`);
  }
  if (/\.doc$/iu.test(fileName) || isOle2LegacyDoc(buffer)) {
    throw new HttpError(422, "Legacy .doc format detected. Please save or export the file as .docx or .pdf and upload again.");
  }
  const format = detectDocumentFormat(buffer, fileName, mimeType);
  if (!format) throw new HttpError(400, "The file extension, MIME type, and document signature must match a supported format.");

  const hash = createHash("sha256").update(buffer).digest("hex");
  let extraction = extractionCache.get(hash);
  if (extraction) {
    extractionCache.delete(hash);
    extractionCache.set(hash, extraction);
  } else {
    extraction = extractUncached(buffer, format, apiKey);
    extractionCache.set(hash, extraction);
    while (extractionCache.size > maxCacheEntries) {
      const oldest = extractionCache.keys().next().value;
      if (oldest === undefined) break;
      extractionCache.delete(oldest);
    }
    extraction.catch(() => {
      if (extractionCache.get(hash) === extraction) extractionCache.delete(hash);
    });
  }
  return extraction;
}
