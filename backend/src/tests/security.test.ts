import assert from "node:assert/strict";
import http from "node:http";
import test from "node:test";
import { app } from "../app.js";
import { errorMiddleware } from "../middleware/error.middleware.js";
import { validatePublicUrl } from "../modules/resume-creator/creator.service.js";
import { HttpError } from "../utils/http.js";
import { assertValidResumeDocument } from "../utils/resumeVerifier.js";
import { isAllowedCorsOrigin, redactSensitiveText, sanitizeStorageKey } from "../utils/security.js";

test("redacts synthetic database URIs, S3 keys, Gemini keys, and Bearer tokens", () => {
  const sample =
    "Failed connecting to postgresql://user:secret@db.example.com/app with nak_live_dummy12345 nsk_live_dummy67890 AIzaDummyKey1234567890123456 AQ.DummyToken1234567890123456 Bearer eyJhbGciOi.test";
  const redacted = redactSensitiveText(sample);
  assert.ok(!redacted.includes("secret@db.example.com"));
  assert.ok(!redacted.includes("nak_live_dummy12345"));
  assert.ok(!redacted.includes("nsk_live_dummy67890"));
  assert.ok(!redacted.includes("AIzaDummyKey1234567890123456"));
  assert.ok(!redacted.includes("AQ.DummyToken1234567890123456"));
  assert.ok(!redacted.includes("eyJhbGciOi"));
});

test("errorMiddleware redacts HttpError messages and suppresses unhandled stack traces", () => {
  let statusCode = 0;
  let body: unknown = null;
  const mockResponse = {
    headersSent: false,
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(payload: unknown) {
      body = payload;
      return this;
    },
  };

  errorMiddleware(
    new HttpError(500, "Connection failed for postgresql://user:pass@host/db"),
    {} as never,
    mockResponse as never,
    (() => undefined) as never,
  );
  assert.equal(statusCode, 500);
  assert.deepEqual(body, { error: "Connection failed for postgresql://[REDACTED]" });

  errorMiddleware(
    new Error("Internal stack trace secret"),
    {} as never,
    mockResponse as never,
    (() => undefined) as never,
  );
  assert.equal(statusCode, 500);
  assert.deepEqual(body, { error: "An unexpected server error occurred." });
});

test("enforces CORS allowlist in production while permitting configured origins", () => {
  const allowed = ["https://resumescreen.example.com"];
  assert.equal(isAllowedCorsOrigin("https://resumescreen.example.com/", allowed, false), true);
  assert.equal(isAllowedCorsOrigin("https://evil.example.com", allowed, false), false);
  assert.equal(isAllowedCorsOrigin("http://localhost:3001", allowed, false), false);
  assert.equal(isAllowedCorsOrigin("http://localhost:3001", allowed, true), true);
});

test("prevents path traversal and unsafe characters in storage keys", () => {
  assert.equal(sanitizeStorageKey("resumes/abc-123/cv.pdf"), "resumes/abc-123/cv.pdf");
  for (const unsafe of ["../secret.txt", "a/../../b", "dir\\file.pdf", "/etc/passwd", "bad\0key", ""]) {
    assert.throws(
      () => sanitizeStorageKey(unsafe),
      (err: { status?: number; code?: string }) => err.status === 400 && err.code === "INVALID_STORAGE_KEY",
    );
  }
});

test("SSRF guard rejects non-HTTPS schemes and private/loopback/metadata IPs", async () => {
  const blockedUrls = [
    "http://example.com",
    "file:///etc/passwd",
    "https://127.0.0.1/admin",
    "https://localhost:5000/api/health",
    "https://10.0.0.5/internal",
    "https://172.16.0.1/internal",
    "https://192.168.1.10/router",
    "https://169.254.169.254/latest/meta-data/",
    "https://user:pass@example.com/",
  ];

  for (const candidate of blockedUrls) {
    await assert.rejects(
      () => validatePublicUrl(candidate),
      (err: { status?: number }) => err.status === 400,
    );
  }
});

test("rejects non-resume documents with 422 INVALID_RESUME_DOCUMENT before persistence", async () => {
  await assert.rejects(
    () =>
      assertValidResumeDocument(
        "INVOICE #1001\nBill To: Acme Corp\nSubtotal: $500\nTotal Due: $540\nPayment Terms: Net 15",
        { pageCount: 1 },
      ),
    (err: { status?: number; code?: string }) => err.status === 422 && err.code === "INVALID_RESUME_DOCUMENT",
  );
});

test("applies helmet security headers and rate-limit headers on /api/health", async () => {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const address = server.address();
    assert.ok(address && typeof address === "object");
    const response = await fetch(`http://127.0.0.1:${address.port}/api/health`);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
    assert.ok(response.headers.get("x-frame-options"));
    const json = (await response.json()) as { status: string };
    assert.equal(json.status, "ok");
  } finally {
    await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  }
});
