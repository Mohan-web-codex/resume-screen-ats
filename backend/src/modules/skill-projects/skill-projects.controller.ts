import type { Request, Response } from "express";
import { getUuidParam } from "../../utils/http.js";
import { generateSkillProjects, listSkillProjects, skillProjectRequestSchema, skillProjectsResponseSchema } from "./skill-projects.service.js";

export async function generateSkillProjectsController(request: Request, response: Response): Promise<void> {
  response.json(skillProjectsResponseSchema.parse(await generateSkillProjects(getUuidParam(request.params.resumeId), skillProjectRequestSchema.parse(request.body))));
}

export async function listSkillProjectsController(request: Request, response: Response): Promise<void> {
  response.json(skillProjectsResponseSchema.parse(await listSkillProjects(getUuidParam(request.params.resumeId))));
}
