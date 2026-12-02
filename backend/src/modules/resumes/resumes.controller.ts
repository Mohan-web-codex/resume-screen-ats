import type { Request, Response } from "express";
import { getUuidParam, HttpError, RequestValidationError } from "../../utils/http.js";
import { z } from "zod";
import { deleteResponseSchema, getResumeFile, getResumeOrThrow, listResumeSummaries, removeResume, resumeListResponseSchema, simulateResumeScore, simulateScoreRequestSchema, simulateScoreResponseSchema, uploadResume, uploadResponseSchema } from "./resumes.service.js";

export async function uploadResumeController(request: Request, response: Response): Promise<void> {
  if (!request.file) throw new HttpError(400, "Select a supported resume file in the 'resume' field.");
  const header = request.headers["x-gemini-api-key"];
  if (Array.isArray(header)) throw new HttpError(400, "Invalid x-gemini-api-key header.");
  const parsedKey = header === undefined ? undefined : z.string().trim().min(1).max(512).safeParse(header);
  if (parsedKey && !parsedKey.success) throw new RequestValidationError(parsedKey.error.flatten());
  response.status(201).json(uploadResponseSchema.parse(await uploadResume(request.file, parsedKey?.data)));
}

export async function listResumesController(_request: Request, response: Response): Promise<void> {
  response.json(resumeListResponseSchema.parse(await listResumeSummaries()));
}

export async function getResumeController(request: Request, response: Response): Promise<void> {
  response.json(uploadResponseSchema.shape.resume.parse(await getResumeOrThrow(getUuidParam(request.params.id))));
}

export async function getResumeFileController(request: Request, response: Response): Promise<void> {
  const { resume, file } = await getResumeFile(getUuidParam(request.params.id));
  response.setHeader("Content-Type", resume.fileType);
  response.setHeader("Content-Disposition", `inline; filename="${encodeURIComponent(resume.fileName)}"`);
  response.setHeader("Content-Length", file.length);
  response.end(file);
}

export async function deleteResumeController(request: Request, response: Response): Promise<void> {
  response.json(deleteResponseSchema.parse(await removeResume(getUuidParam(request.params.id))));
}

export async function simulateResumeScoreController(request: Request, response: Response): Promise<void> {
  const parsed = simulateScoreRequestSchema.safeParse(request.body);
  if (!parsed.success) throw new RequestValidationError(parsed.error.flatten());
  response.json(simulateScoreResponseSchema.parse(await simulateResumeScore(getUuidParam(request.params.id), parsed.data)));
}
