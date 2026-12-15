import assert from "node:assert/strict";
import test from "node:test";
import { assertValidResumeDocument, verifyResumeDocument } from "./resumeVerifier.js";

const VALID_RESUME = `
Aarav Sharma
aarav.sharma@example.com | +91 9876543210 | linkedin.com/in/aarav-sharma | Bengaluru, India

Summary
Full-stack software engineer with 3 years of experience building TypeScript and React applications.

Experience
Software Engineer | Acme Cloud | 2023 - Present
- Built REST APIs with Express, Postgres, and Redis serving 120k monthly requests.
- Reduced p95 latency by 34% via query indexing and response caching.

Skills
TypeScript, React, Next.js, Node.js, PostgreSQL, Docker

Education
B.Tech in Computer Science, NIT Surathkal, 2019 - 2023
`;

const INVOICE_TEXT = `
INVOICE #INV-2026-0412
Bill To: Northwind Traders
Ship To: 42 Market Street, San Francisco, CA
Payment Terms: Net 30
Subtotal: $2,400.00
Tax Rate: 8.5%
Sales Tax: $204.00
Total Due: $2,604.00
Thank you for your business. Please remit payment by March 30, 2026.
`;

const CERTIFICATE_TEXT = `
Certificate of Completion
This is to certify that Priya Nair has successfully completed the course
"Advanced Cloud Architecture" on December 10, 2025.
Awarded to Priya Nair for outstanding participation and project completion.
Instructor Signature | Academy Director
`;

const CODE_DUMP_TEXT = `
import express from "express";
import { z } from "zod";

export const router = express.Router();
const schema = z.object({ id: z.string() });
function handleRequest(req, res) {
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ ok: false });
  }
  return res.status(200).json({ ok: true });
}
`;

test("accepts a genuine resume with contact line and standard sections", async () => {
  const result = await verifyResumeDocument(VALID_RESUME, { pageCount: 1 });
  assert.equal(result.isResume, true);
  assert.equal(result.signals.hasContactLine, true);
  assert.ok(result.signals.matchedSections.includes("experience"));
  assert.ok(result.signals.matchedSections.includes("skills"));
  assert.ok(result.signals.matchedSections.includes("education"));
});

test("rejects invoices and billing statements with 422", async () => {
  await assert.rejects(
    () => assertValidResumeDocument(INVOICE_TEXT, { pageCount: 1 }),
    (error: { status?: number; code?: string; message?: string }) =>
      error.status === 422 && error.code === "INVALID_RESUME_DOCUMENT" && /invoice/iu.test(error.message ?? ""),
  );
});

test("rejects standalone certificates without full resume sections", async () => {
  await assert.rejects(
    () => assertValidResumeDocument(CERTIFICATE_TEXT, { pageCount: 1 }),
    (error: { status?: number; code?: string; message?: string }) =>
      error.status === 422 && error.code === "INVALID_RESUME_DOCUMENT" && /certificate/iu.test(error.message ?? ""),
  );
});

test("rejects source code or log dumps", async () => {
  await assert.rejects(
    () => assertValidResumeDocument(CODE_DUMP_TEXT, { pageCount: 1 }),
    (error: { status?: number; code?: string; message?: string }) =>
      error.status === 422 && error.code === "INVALID_RESUME_DOCUMENT" && /source code/iu.test(error.message ?? ""),
  );
});

test("rejects empty or sparse text", async () => {
  await assert.rejects(
    () => assertValidResumeDocument("Hello world", { pageCount: 1 }),
    (error: { status?: number; code?: string }) =>
      error.status === 422 && error.code === "INVALID_RESUME_DOCUMENT",
  );
});
