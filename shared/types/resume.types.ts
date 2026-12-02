export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ResumeTextBlock {
  text: string;
  page: number;
  bounds: BoundingBox;
}

export interface ResumeSection {
  heading: string;
  content: string[];
}

export interface ParsedResume {
  id: string;
  fileName: string;
  plainText: string;
  textBlocks: ResumeTextBlock[];
  sections: ResumeSection[];
  createdAt: string;
}

export interface ExtractionBlock {
  id: string;
  page: number;
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
  fontName: string;
  pageWidth: number;
  pageHeight: number;
}

export interface ParserTrap {
  severity: "low" | "medium" | "high";
  type: "scanned_page" | "low_text" | "column_collision" | "header_footer" | "icon_character" | "table_layout" | "embedded_image" | "image_only_resume";
  page: number;
  snippet: string;
  fixAdvice: string;
}

export interface ExtractedPage {
  page: number;
  text: string;
  blocks: ExtractionBlock[];
  pageWidth: number;
  pageHeight: number;
}

export interface ParsedProfile {
  contact: { name: string | null; email: string | null; phone: string | null; location: string | null; links: string[] };
  summary: string;
  skills: string[];
  experience: { title: string; organization: string; dates: string; bullets: string[] }[];
  projects: { name: string; bullets: string[] }[];
  education: { institution: string; qualification: string; dates: string }[];
}

export interface ResumeRecord {
  id: string;
  fileName: string;
  fileType: "application/pdf" | "application/vnd.openxmlformats-officedocument.wordprocessingml.document" | "image/png" | "image/jpeg" | "image/webp";
  fileSize: number;
  pageCount: number;
  storagePath: string;
  rawText: string;
  extractedPages: ExtractedPage[];
  parserTraps: ParserTrap[];
  parsedProfile: ParsedProfile;
  selectedDreamJob: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ResumeSummary {
  id: string;
  fileName: string;
  fileType: ResumeRecord["fileType"];
  fileSize: number;
  pageCount: number;
  selectedDreamJob: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UploadResponse {
  resume: ResumeRecord;
  executionMode: "ai" | "heuristic";
}
