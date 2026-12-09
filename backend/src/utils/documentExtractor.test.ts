import assert from "node:assert/strict";
import test from "node:test";
import { crc32, deflateRawSync } from "node:zlib";
import { MAX_DOCUMENT_UPLOAD_BYTES, MAX_DOCUMENT_UPLOAD_LABEL } from "../../../shared/uploadLimits.js";
import { extractDocument } from "./documentExtractor.js";
import { isSparseOrCorruptedText } from "./pdfExtractor.js";

function buildMinimalZip(entries: Array<{ name: string; content: string }>): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, "utf8");
    const rawBuf = Buffer.from(entry.content, "utf8");
    const compressed = deflateRawSync(rawBuf);
    const crc = crc32(rawBuf) >>> 0;

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(8, 8);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(rawBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localParts.push(localHeader, nameBuf, compressed);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(8, 10);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(rawBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt32LE(offset, 42);
    centralParts.push(centralHeader, nameBuf);

    offset += localHeader.length + nameBuf.length + compressed.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);

  return Buffer.concat([...localParts, centralDir, eocd]);
}

test("rejects oversized documents before invoking a format extractor", async () => {
  await assert.rejects(
    extractDocument(Buffer.alloc(MAX_DOCUMENT_UPLOAD_BYTES + 1), "resume.pdf"),
    new RegExp(MAX_DOCUMENT_UPLOAD_LABEL),
  );
});

test("rejects legacy .doc OLE2 uploads with 422 guidance", async () => {
  const ole2Header = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0x00, 0x00]);
  await assert.rejects(
    extractDocument(ole2Header, "legacy.doc"),
    /Legacy \.doc format detected/iu,
  );
});

test("rejects corrupt PDF uploads with 422 guidance", async () => {
  await assert.rejects(
    extractDocument(Buffer.from("%PDF-1.4\ncorrupt"), "corrupt.pdf", "application/pdf"),
    /password-protected or corrupted/iu,
  );
});

test("detects sparse or corrupted PDF text reliably", () => {
  assert.equal(isSparseOrCorruptedText(""), true);
  assert.equal(isSparseOrCorruptedText("Name\nEmail"), true);
  assert.equal(isSparseOrCorruptedText("A".repeat(140)), false);
});

test("extracts DOCX header XML and Word textbox content", async () => {
  const docxBuffer = buildMinimalZip([
    {
      name: "[Content_Types].xml",
      content: `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>`,
    },
    {
      name: "word/header1.xml",
      content: `<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:r><w:t>HEADER CONTACT: priya.dev@example.com | +91 98765 43210</w:t></w:r></w:p></w:hdr>`,
    },
    {
      name: "word/document.xml",
      content: `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>PRIYA N</w:t></w:r></w:p><w:p><w:r><w:pict><v:shape><v:textbox><w:txbxContent><w:p><w:r><w:t>TECHNICAL SKILLS: TypeScript, Docker, Kubernetes</w:t></w:r></w:p></w:txbxContent></v:textbox></v:shape></w:pict></w:r></w:p></w:body></w:document>`,
    },
  ]);

  const result = await extractDocument(
    docxBuffer,
    "textbox-header.docx",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  );
  assert.match(result.rawText, /priya\.dev@example\.com/u);
  assert.match(result.rawText, /Kubernetes/u);
  assert(result.parserTraps.some((trap) => trap.type === "header_footer"));
});
