import type { Request, Response } from "express";
import { z } from "zod";
import { HttpError, RequestValidationError } from "../../utils/http.js";
import {
  creatorExportRequestSchema,
  saveAndAnalyzeRequestSchema,
  scanCreatorImage,
  scanUrlRequestSchema,
  scanCreatorUrl,
  exportCreatorDraft,
  saveAndAnalyzeDraft,
} from "./creator.service.js";

function parseBody<T>(schema: z.ZodType<T>, body: unknown): T {
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new RequestValidationError(parsed.error.flatten());
  return parsed.data;
}

export async function scanCreatorImageController(request: Request, response: Response): Promise<void> {
  if (!request.file) throw new HttpError(400, "Select an image in the 'image' field.");
  response.status(200).json(await scanCreatorImage(request.file));
}

export async function scanCreatorUrlController(request: Request, response: Response): Promise<void> {
  const { url } = parseBody(scanUrlRequestSchema, request.body);
  response.status(200).json(await scanCreatorUrl(url));
}

export async function exportCreatorDraftController(request: Request, response: Response): Promise<void> {
  const { draft, format } = parseBody(creatorExportRequestSchema, request.body);
  const file = await exportCreatorDraft(draft, format);
  const isPdf = format === "pdf";
  response.setHeader("Content-Type", isPdf
    ? "application/pdf"
    : "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
  response.setHeader("Content-Disposition", `attachment; filename="resume.${format}"`);
  response.setHeader("Content-Length", file.length);
  response.end(file);
}

export async function saveAndAnalyzeDraftController(request: Request, response: Response): Promise<void> {
  const { draft } = parseBody(saveAndAnalyzeRequestSchema, request.body);
  response.status(201).json(await saveAndAnalyzeDraft(draft));
}
