import "dotenv/config";
import { z } from "zod";

/**
 * Parses a comma-separated `FRONTEND_URL` list into normalized HTTP/HTTPS origin strings
 * (without trailing slashes) for multi-domain production CORS matching.
 */
function parseFrontendOrigins(raw: string): string[] {
  const parts = raw
    .split(",")
    .map((entry) => entry.trim().replace(/\/+$/u, ""))
    .filter(Boolean);
  if (!parts.length) return ["http://localhost:3001"];
  return parts.map((entry) => {
    const parsed = new URL(entry);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new Error(`Invalid FRONTEND_URL protocol: ${entry}`);
    }
    return parsed.origin;
  });
}

const optionalTrimmed = z.string().optional().transform((value) => value?.trim() || undefined);
const optionalUrl = z.string().url().optional().or(z.literal("")).transform((value) => value?.trim() || undefined);

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(5101),
  FRONTEND_URL: z.string().default("http://localhost:3001"),
  GEMINI_API_KEY: optionalTrimmed,
  GEMINI_MODEL: z.string().trim().optional().transform((value) => value || "gemini-2.5-flash"),
  GEMINI_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60000).default(8000),
  DATABASE_URL: optionalTrimmed.refine(
    (value) => !value || /^postgres(?:ql)?:\/\//iu.test(value),
    "DATABASE_URL must be a postgres:// or postgresql:// connection string.",
  ),
  NEON_STORAGE_ENDPOINT: optionalUrl,
  NEON_STORAGE_BUCKET: z.string().optional().transform((value) => value?.trim() || "resumes"),
  NEON_STORAGE_REGION: z.string().optional().transform((value) => value?.trim() || "us-east-1"),
  NEON_STORAGE_ACCESS_KEY_ID: optionalTrimmed,
  NEON_STORAGE_SECRET_ACCESS_KEY: optionalTrimmed,
  AWS_ENDPOINT_URL_S3: optionalUrl,
  AWS_REGION: optionalTrimmed,
  AWS_ACCESS_KEY_ID: optionalTrimmed,
  AWS_SECRET_ACCESS_KEY: optionalTrimmed,
  SUPABASE_URL: optionalUrl,
  SUPABASE_SERVICE_ROLE_KEY: optionalTrimmed,
  SUPABASE_STORAGE_BUCKET: z.string().default("resumes"),
});

const rawEnv = envSchema.parse(process.env);

export const allowedFrontendOrigins = parseFrontendOrigins(rawEnv.FRONTEND_URL);

export const env = {
  ...rawEnv,
  NEON_STORAGE_ENDPOINT: rawEnv.NEON_STORAGE_ENDPOINT ?? rawEnv.AWS_ENDPOINT_URL_S3,
  NEON_STORAGE_REGION: rawEnv.AWS_REGION ?? rawEnv.NEON_STORAGE_REGION,
  NEON_STORAGE_ACCESS_KEY_ID: rawEnv.NEON_STORAGE_ACCESS_KEY_ID ?? rawEnv.AWS_ACCESS_KEY_ID,
  NEON_STORAGE_SECRET_ACCESS_KEY: rawEnv.NEON_STORAGE_SECRET_ACCESS_KEY ?? rawEnv.AWS_SECRET_ACCESS_KEY,
};
