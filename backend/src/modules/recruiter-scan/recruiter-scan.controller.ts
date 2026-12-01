import type { Request, Response } from "express";
import { getUuidParam } from "../../utils/http.js";
import { getRecruiterScan, recruiterScanResponseSchema } from "./recruiter-scan.service.js";

export async function getRecruiterScanController(request: Request, response: Response): Promise<void> {
  response.json(recruiterScanResponseSchema.parse(await getRecruiterScan(getUuidParam(request.params.resumeId))));
}
