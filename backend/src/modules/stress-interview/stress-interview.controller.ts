import type { Request, Response } from "express";
import { getUuidParam } from "../../utils/http.js";
import { evaluateStressInterview, startStressInterview, stressInterviewEvaluateRequestSchema, stressInterviewEvaluationResponseSchema, stressInterviewStartRequestSchema, stressInterviewStartResponseSchema } from "./stress-interview.service.js";

export async function startStressInterviewController(request: Request, response: Response): Promise<void> {
  const body = stressInterviewStartRequestSchema.parse(request.body);
  response.json(stressInterviewStartResponseSchema.parse(await startStressInterview(getUuidParam(request.params.resumeId), body.targetRole)));
}

export async function evaluateStressInterviewController(request: Request, response: Response): Promise<void> {
  const body = stressInterviewEvaluateRequestSchema.parse(request.body);
  response.json(stressInterviewEvaluationResponseSchema.parse(await evaluateStressInterview(getUuidParam(request.params.resumeId), body)));
}
