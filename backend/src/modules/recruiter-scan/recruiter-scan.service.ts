import { z } from "zod";
import { getResumeOrThrow } from "../resumes/resumes.service.js";

type TextLine = { y: number; fontSize: number; text: string };

function extractTextLines(page: Awaited<ReturnType<typeof getResumeOrThrow>>["extractedPages"][number]): TextLine[] {
  const sortedBlocks = page.blocks.slice().sort((a, b) => a.y - b.y || a.x - b.x);
  const lines: TextLine[] = [];
  for (const block of sortedBlocks) {
    const line = lines[lines.length - 1];
    if (line && Math.abs(line.y - block.y) < 4) {
      line.text += ` ${block.text}`;
      line.fontSize = Math.max(line.fontSize, block.fontSize);
    } else {
      lines.push({ y: block.y, fontSize: block.fontSize, text: block.text });
    }
  }
  return lines;
}

function findDenseParagraphs(
  page: Awaited<ReturnType<typeof getResumeOrThrow>>["extractedPages"][number],
): z.infer<typeof recruiterScanResponseSchema>["denseParagraphs"] {
  const lines = extractTextLines(page);
  const paragraphs: z.infer<typeof recruiterScanResponseSchema>["denseParagraphs"] = [];
  let current: TextLine[] = [];
  const flush = () => {
    if (!current.length) return;
    const text = current.map((line) => line.text).join(" ");
    const words = text.split(/\s+/u).filter(Boolean);
    if (current.length > 3 || words.length > 45) {
      paragraphs.push({ page: page.page, text, wordCount: words.length, lineCount: current.length });
    }
    current = [];
  };
  const isSectionHeading = (text: string) =>
    /^(?:summary|professional summary|experience|work experience|employment|skills|technical skills|projects|education|certifications?|achievements|leadership|activities)\s*$/iu.test(text.trim());
  const isBullet = (text: string) => /^\s*[-*•]\s*/u.test(text);
  for (const line of lines) {
    const previous = current[current.length - 1];
    const startsNewParagraph = !previous ||
      Math.abs(line.y - previous.y) > Math.max(18, previous.fontSize * 1.8) ||
      isSectionHeading(line.text) ||
      isBullet(line.text) ||
      isSectionHeading(previous.text) ||
      isBullet(previous.text);
    if (startsNewParagraph) flush();
    current.push(line);
    if (isSectionHeading(line.text) || isBullet(line.text)) flush();
  }
  flush();
  return paragraphs;
}

export const recruiterScanResponseSchema = z.object({
  resumeId: z.string(),
  topThirdAnchorScore: z.number().min(0).max(100),
  fPatternScannabilityScore: z.number().min(0).max(100),
  quantifiedMetricRatio: z.number().min(0).max(1),
  denseParagraphs: z.array(z.object({ page: z.number(), text: z.string(), wordCount: z.number(), lineCount: z.number() })),
  spotlightZones: z.array(z.object({ page: z.number(), label: z.string(), type: z.enum(["anchor", "dense_warning"]) })),
  executionMode: z.enum(["ai", "heuristic"]),
});

export async function getRecruiterScan(resumeId: string) {
  const resume = await getResumeOrThrow(resumeId);
  const spotlightZones: z.infer<typeof recruiterScanResponseSchema>["spotlightZones"] = [];
  const denseParagraphs: z.infer<typeof recruiterScanResponseSchema>["denseParagraphs"] = [];
  let topAnchors = 0;
  let leftAligned = 0;
  let blockTotal = 0;
  for (const page of resume.extractedPages) {
    const anchors = page.blocks.filter((block) =>
      block.y <= page.pageHeight / 3 && /[A-Z]{2,}|experience|skills|engineer|manager|developer|summary/iu.test(block.text),
    );
    topAnchors += anchors.length;
    for (const anchor of anchors.slice(0, 4)) {
      spotlightZones.push({ page: page.page, label: anchor.text.slice(0, 80), type: "anchor" });
    }
    blockTotal += page.blocks.length;
    leftAligned += page.blocks.filter((block) => block.x <= page.pageWidth * 0.18).length;
    const pageDenseParagraphs = findDenseParagraphs(page);
    for (const paragraph of pageDenseParagraphs) {
      denseParagraphs.push(paragraph);
      spotlightZones.push({ page: page.page, label: paragraph.text.slice(0, 80), type: "dense_warning" });
    }
  }
  const blocks = resume.extractedPages.flatMap((page) => page.blocks);
  const anchorTarget = Math.max(1, resume.pageCount * 3);
  const metricItems = resume.rawText.split(/\r?\n/u).filter((line) => line.trim().length > 15);
  const metricRatio = metricItems.length
    ? metricItems.filter((line) => /\d+(?:\.\d+)?%?|\$\d+/u.test(line)).length / metricItems.length
    : 0;
  return recruiterScanResponseSchema.parse({
    resumeId,
    topThirdAnchorScore: Math.min(100, Math.round((topAnchors / anchorTarget) * 100)),
    fPatternScannabilityScore: blockTotal ? Math.round((leftAligned / blockTotal) * 100) : 0,
    quantifiedMetricRatio: Number(metricRatio.toFixed(2)),
    denseParagraphs,
    spotlightZones,
    executionMode: "heuristic",
  });
}
