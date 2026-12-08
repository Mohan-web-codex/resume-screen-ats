function sanitizePdfText(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/gu, "")
    .replace(/[–—]/gu, "-")
    .replace(/[“”]/gu, '"')
    .replace(/[‘’]/gu, "'")
    .replace(/[^\x20-\x7E]/gu, " ");
}

function escapePdfText(value: string): string {
  return sanitizePdfText(value)
    .replace(/\\/gu, "\\\\")
    .replace(/\(/gu, "\\(")
    .replace(/\)/gu, "\\)");
}

function wrapLine(text: string, maxChars: number): string[] {
  const words = sanitizePdfText(text).split(/\s+/u).filter(Boolean);
  if (!words.length) return [""];
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word.length > maxChars ? word.slice(0, maxChars) : word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export interface ReportPdfSection {
  heading: string;
  lines: string[];
}

export function buildReportPdfBlob(
  title: string,
  subtitle: string,
  sections: ReportPdfSection[],
): Blob {
  const pages: string[][] = [[]];
  let y = 740;

  const pushCommand = (cmd: string, lineStep: number) => {
    if (y - lineStep < 54) {
      pages.push([]);
      y = 740;
    }
    pages[pages.length - 1].push(cmd);
    y -= lineStep;
  };

  for (const line of wrapLine(title, 62)) {
    pushCommand(`BT /F2 16 Tf 54 ${y} Td (${escapePdfText(line)}) Tj ET`, 22);
  }
  for (const line of wrapLine(subtitle, 84)) {
    pushCommand(`BT /F1 9.5 Tf 54 ${y} Td (${escapePdfText(line)}) Tj ET`, 14);
  }
  y -= 10;

  for (const section of sections) {
    if (y - 38 < 54) {
      pages.push([]);
      y = 740;
    }
    y -= 6;
    pushCommand(`BT /F2 11 Tf 54 ${y} Td (${escapePdfText(section.heading)}) Tj ET`, 16);
    for (const rawLine of section.lines) {
      for (const wrapped of wrapLine(rawLine, 86)) {
        pushCommand(`BT /F1 9.5 Tf 54 ${y} Td (${escapePdfText(wrapped)}) Tj ET`, 13.5);
      }
    }
  }

  const objects: string[] = [];
  const pageObjectIds: number[] = [];
  const fontRegularId = 3;
  const fontBoldId = 4;

  objects.push("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  objects.push(""); // placeholder for /Pages
  objects.push("3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n");
  objects.push("4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n");

  let nextId = 5;
  for (const cmds of pages) {
    const pageId = nextId++;
    const contentId = nextId++;
    pageObjectIds.push(pageId);
    const stream = cmds.join("\n");
    objects.push(
      `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${fontRegularId} 0 R /F2 ${fontBoldId} 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`,
    );
    objects.push(
      `${contentId} 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n`,
    );
  }

  objects[1] = `2 0 obj\n<< /Type /Pages /Kids [${pageObjectIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageObjectIds.length} >>\nendobj\n`;

  let source = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(source.length);
    source += obj;
  }
  const xrefOffset = source.length;
  source += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) {
    source += `${String(offset).padStart(10, "0")} 00000 n \n`;
  }
  source += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return new Blob([source], { type: "application/pdf" });
}
