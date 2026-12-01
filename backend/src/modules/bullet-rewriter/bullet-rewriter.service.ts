import { z } from "zod";
import { insertModuleRecord, newId } from "../../config/db.js";
import { generateJson } from "../../config/llm.js";
import { getResumeOrThrow } from "../resumes/resumes.service.js";

export const bulletRewriteRequestSchema = z.object({
  jobDescription: z.string().trim().min(5).max(20000),
  bullets: z.array(z.string().trim().min(3).max(1000)).max(30).optional(),
});
const rewriteItemsSchema = z.array(z.object({
  originalBullet: z.string(),
  rewrittenBullet: z.string(),
  placeholders: z.array(z.string()),
  alignmentRationale: z.string(),
}));
export const bulletRewriteResponseSchema = z.object({
  rewrites: rewriteItemsSchema,
  executionMode: z.enum(["ai", "heuristic"]),
});

function metricPlaceholder(bullet: string): string {
  if (/latency|performance|load time|response time/iu.test(bullet)) return "[add % latency drop]";
  if (/customer|user|client/iu.test(bullet)) return "[add user count]";
  if (/revenue|sales|cost/iu.test(bullet)) return "[add revenue or cost impact]";
  return "[add measurable impact]";
}

const quantifiedImpactPattern = /(?:\b\d+(?:,\d{3})*(?:\.\d+)?\s*(?:%|users?|customers?|clients?|requests?|transactions?|hours?|days?|weeks?|months?|years?|ms|seconds?|dollars?)\b|\$\s?\d|\b\d+(?:\.\d+)?%)/iu;

function numericFacts(value: string): string[] {
  return value.replace(/\[add [^\]]+\]/giu, "").match(/\d+(?:[,.]\d+)*(?:\.\d+)?%?/gu) ?? [];
}

function fallbackRewrites(bullets: string[], jobDescription: string) {
  const jdTerms = Array.from(new Set(jobDescription.match(/\b[A-Za-z][A-Za-z+#.-]{2,}\b/gu) ?? []))
    .filter((term) => !/^(the|and|for|with|you|will|are|our|this|that|from|have|has|your|role|job|team)$/iu.test(term));
  return bullets.map((originalBullet) => {
    const shared = jdTerms.filter((term) => originalBullet.toLowerCase().includes(term.toLowerCase())).slice(0, 3);
      const hasQuantifiedImpact = /(?:\b\d+(?:\.\d+)?%|\$\s?\d|\b\d+\s+(?:users?|customers?|clients?|requests?|transactions?|hours?|days?|weeks?|months?|years?)\b)/iu.test(originalBullet);
      const placeholder = hasQuantifiedImpact ? null : metricPlaceholder(originalBullet);
    const suffix = placeholder ? ` — ${placeholder}` : "";
    return {
      originalBullet,
      rewrittenBullet: `${originalBullet.trim()}${suffix}`,
      placeholders: placeholder ? [placeholder] : [],
      alignmentRationale: shared.length
        ? `Preserves the original claim while retaining job-description language: ${shared.join(", ")}.`
        : "Preserves the original claim without introducing unverified qualifications or results.",
    };
  });
}

export async function rewriteBullets(resumeId: string, input: z.infer<typeof bulletRewriteRequestSchema>) {
  const resume = await getResumeOrThrow(resumeId);
  const bullets = input.bullets?.length
    ? input.bullets
    : [...resume.parsedProfile.experience.flatMap((entry) => entry.bullets), ...resume.parsedProfile.projects.flatMap((project) => project.bullets)].filter(Boolean);
  const safeBullets = bullets.length ? bullets : resume.rawText.split(/\r?\n/u).map((line) => line.replace(/^[•*-]\s*/u, "").trim()).filter((line) => line.length > 12).slice(0, 8);
  const generated = await generateJson(
    `Rewrite the following resume bullet(s) for this job description, preserving all facts. Never invent metrics or numbers. Do not assert new accomplishments. If a bullet has no measurable impact, append a specific editable placeholder such as [add % latency drop] or [add user count]. Return JSON array items with originalBullet, rewrittenBullet, placeholders (array of exact bracket tokens), alignmentRationale. Job description: ${input.jobDescription}\nBullets: ${JSON.stringify(safeBullets)}`,
    rewriteItemsSchema,
    () => fallbackRewrites(safeBullets, input.jobDescription),
  );
  const result = generated.data;
  const rewrites = safeBullets.map((originalBullet, index) => {
    const item = result[index];
    if (!item) return fallbackRewrites([originalBullet], input.jobDescription)[0];
    const sourceNumbers = numericFacts(originalBullet);
    const rewrittenNumbers = numericFacts(item.rewrittenBullet);
    const addedNumber = rewrittenNumbers.some((number) => !sourceNumbers.includes(number));
    const droppedNumber = sourceNumbers.some((number) => !rewrittenNumbers.includes(number));
    if (addedNumber || droppedNumber) return fallbackRewrites([originalBullet], input.jobDescription)[0];
    const placeholders = Array.from(item.rewrittenBullet.matchAll(/\[add [^\]]+\]/giu), (match) => match[0]);
    let rewrittenBullet = item.rewrittenBullet;
    if (!quantifiedImpactPattern.test(originalBullet) && placeholders.length === 0) {
      const placeholder = metricPlaceholder(originalBullet);
      rewrittenBullet = `${rewrittenBullet.trim()} — ${placeholder}`;
      placeholders.push(placeholder);
    }
    return { ...item, originalBullet, rewrittenBullet, placeholders };
  });
  await insertModuleRecord("bullet_rewrites", {
    id: newId(), resumeId, jobDescription: input.jobDescription, rewrites, createdAt: new Date().toISOString(),
  });
  return bulletRewriteResponseSchema.parse({ rewrites, executionMode: generated.executionMode });
}
