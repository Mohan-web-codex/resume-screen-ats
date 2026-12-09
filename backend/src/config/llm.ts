import { GoogleGenAI } from "@google/genai";
import type { ZodType } from "zod";
import { env } from "./env.js";

export type ExecutionMode = "ai" | "heuristic";
export interface JsonGenerationResult<T> {
  data: T;
  executionMode: ExecutionMode;
}

export interface JsonImageInput {
  data: Buffer;
  mimeType: string;
}

const defaultAi = env.GEMINI_API_KEY ? new GoogleGenAI({ apiKey: env.GEMINI_API_KEY }) : null;
export const executionMode: "ai" | "heuristic" = defaultAi ? "ai" : "heuristic";

export function hasGeminiAccess(apiKey?: string): boolean {
  return Boolean(apiKey?.trim() || defaultAi);
}

export async function generateJson<T>(
  prompt: string,
  schema: ZodType<T>,
  fallback: () => T,
  options: { apiKey?: string; image?: JsonImageInput } = {},
): Promise<JsonGenerationResult<T>> {
  const apiKey = options.apiKey?.trim();
  const ai = apiKey ? new GoogleGenAI({ apiKey }) : defaultAi;
  if (!ai) return { data: schema.parse(fallback()), executionMode: "heuristic" };
  try {
    const result = await ai.models.generateContent({
      model: env.GEMINI_MODEL,
      contents: options.image
        ? [{
          role: "user",
          parts: [
            { text: prompt },
            { inlineData: { mimeType: options.image.mimeType, data: options.image.data.toString("base64") } },
          ],
        }]
        : prompt,
      config: {
        responseMimeType: "application/json",
        abortSignal: AbortSignal.timeout(env.GEMINI_TIMEOUT_MS),
      },
    });
    const responseText = result.text;
    if (!responseText) throw new Error("Gemini returned an empty response.");
    let parsed: unknown;
    try {
      parsed = JSON.parse(responseText);
    } catch {
      throw new Error("Gemini returned invalid JSON.");
    }
    return { data: schema.parse(parsed), executionMode: "ai" };
  } catch {
    console.warn("Gemini response failed validation or timed out; using the heuristic fallback.");
    return { data: schema.parse(fallback()), executionMode: "heuristic" };
  }
}

