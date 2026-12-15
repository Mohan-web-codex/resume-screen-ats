import { HttpError } from "./http.js";

const SECRET_PATTERNS: Array<{ pattern: RegExp; replacement: string }> = [
  { pattern: /postgres(?:ql)?:\/\/[^\s"'`]+/giu, replacement: "postgresql://[REDACTED]" },
  { pattern: /\b(?:nak|nsk)_live_[a-zA-Z0-9_-]+/gu, replacement: "[REDACTED_KEY]" },
  { pattern: /\bAIza[0-9A-Za-z_-]{16,}/gu, replacement: "[REDACTED_API_KEY]" },
  { pattern: /\bAQ\.[0-9A-Za-z_-]{16,}/gu, replacement: "[REDACTED_API_KEY]" },
  { pattern: /\bBearer\s+[0-9A-Za-z._-]+/giu, replacement: "Bearer [REDACTED]" },
  { pattern: /([?&](?:api_?key|token|secret)=)[^&\s]+/giu, replacement: "$1[REDACTED]" },
];

/**
 * Redacts database URIs, S3 credentials, and API keys from error messages or logs.
 */
export function redactSensitiveText(input: string): string {
  let output = input;
  for (const { pattern, replacement } of SECRET_PATTERNS) {
    output = output.replace(pattern, replacement);
  }
  return output;
}

/**
 * Validates and normalizes an object storage key to prevent path traversal or injection.
 */
export function sanitizeStorageKey(key: string): string {
  const trimmed = key.trim();
  if (
    !trimmed ||
    trimmed.includes("\0") ||
    trimmed.includes("\\") ||
    trimmed.startsWith("/") ||
    trimmed.includes("..") ||
    !/^[a-zA-Z0-9._/-]+$/u.test(trimmed)
  ) {
    throw new HttpError(400, "Invalid storage object key.", "INVALID_STORAGE_KEY");
  }
  return trimmed;
}

/**
 * Checks whether an HTTP Origin header is permitted by the configured CORS allowlist.
 */
export function isAllowedCorsOrigin(
  origin: string | undefined,
  allowedOrigins: string[],
  isDevelopment: boolean,
): boolean {
  const normalizedOrigin = origin?.replace(/\/+$/u, "");
  if (!normalizedOrigin) return true;
  if (allowedOrigins.includes(normalizedOrigin)) return true;
  if (isDevelopment && /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/u.test(normalizedOrigin)) {
    return true;
  }
  return false;
}
