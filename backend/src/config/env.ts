import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(5101),
  FRONTEND_URL: z.string().url().default("http://localhost:3001"),
  GEMINI_API_KEY: z.string().optional().transform((value) => value || undefined),
  GEMINI_MODEL: z.string().trim().optional().transform((value) => value || "gemini-4-hydrogen"),
  GEMINI_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60000).default(8000),
  SUPABASE_URL: z.string().url().optional().or(z.literal("")).transform((value) => value || undefined),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional().transform((value) => value || undefined),
  SUPABASE_STORAGE_BUCKET: z.string().default("resumes"),
});

export const env = envSchema.parse(process.env);
