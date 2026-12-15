/**
 * Removes stray PDF font-glyph artifacts (?, replacement char, PUA icons)
 * from extracted resume text before rendering in UI previews.
 */
export function sanitizeResumeText(text: string): string {
  if (!text) return "";
  return text
    .replace(/[\uFFFD\uE000-\uF8FF]/gu, " ")
    .replace(/^\s*\?\s+/gmu, "• ")
    .replace(/\s+\?\s+(?=[A-Za-z0-9@+])/gu, " · ")
    .replace(/\s{2,}/gu, " ")
    .trim();
}
