import { GoogleGenAI } from "@google/genai";
import type { ZodType } from "zod";
import { env } from "./env.js";

export type ExecutionMode = "ai" | "heuristic";
export interface JsonGenerationResult<T> {
  data: T;
  executionMode: ExecutionMode;
}

const ai = env.GEMINI_API_KEY ? new GoogleGenAI({ apiKey: env.GEMINI_API_KEY }) : null;
export const executionMode: "ai" | "heuristic" = ai ? "ai" : "heuristic";

export async function generateJson<T>(
  prompt: string,
  schema: ZodType<T>,
  fallback: () => T,
): Promise<JsonGenerationResult<T>> {
  if (!ai) return { data: schema.parse(fallback()), executionMode: "heuristic" };
  try {
    const result = await ai.models.generateContent({
      model: env.GEMINI_MODEL,
      contents: prompt,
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
  } catch (error) {
    console.warn("Gemini response failed validation or timed out; using the heuristic fallback.", error);
    return { data: schema.parse(fallback()), executionMode: "heuristic" };
  }
}

