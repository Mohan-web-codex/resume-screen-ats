import type { Request, Response } from "express";
import { getUuidParam, RequestValidationError } from "../../utils/http.js";
import { analyzeDreamJob, dreamJobRequestSchema, dreamJobResponseSchema, matchResponseSchema, matchRoles, roleSuggestRequestSchema, roleSuggestResponseSchema, suggestRoles } from "./role-matcher.service.js";

export async function matchRolesController(request: Request, response: Response): Promise<void> {
  response.json(matchResponseSchema.parse(await matchRoles(getUuidParam(request.params.resumeId))));
}

export async function dreamJobController(request: Request, response: Response): Promise<void> {
  const input = dreamJobRequestSchema.parse(request.body);
  response.json(dreamJobResponseSchema.parse(await analyzeDreamJob(getUuidParam(request.params.resumeId), input)));
}

export function suggestRolesController(request: Request, response: Response): void {
  const parsed = roleSuggestRequestSchema.safeParse(request.query);
  if (!parsed.success) throw new RequestValidationError(parsed.error.flatten());
  response.json(roleSuggestResponseSchema.parse(suggestRoles(parsed.data.q)));
}
