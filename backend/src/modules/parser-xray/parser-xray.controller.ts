import type { Request, Response } from "express";
import { getUuidParam } from "../../utils/http.js";
import { getParserXray, xrayResponseSchema } from "./parser-xray.service.js";

export async function getParserXrayController(request: Request, response: Response): Promise<void> {
  response.json(xrayResponseSchema.parse(await getParserXray(getUuidParam(request.params.resumeId))));
}
