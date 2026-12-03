import assert from "node:assert/strict";
import test from "node:test";
import { MAX_DOCUMENT_UPLOAD_BYTES, MAX_DOCUMENT_UPLOAD_LABEL } from "../../../shared/uploadLimits.js";
import { extractDocument } from "./documentExtractor.js";

test("rejects oversized documents before invoking a format extractor", async () => {
  await assert.rejects(
    extractDocument(Buffer.alloc(MAX_DOCUMENT_UPLOAD_BYTES + 1), "resume.pdf"),
    new RegExp(MAX_DOCUMENT_UPLOAD_LABEL),
  );
});
