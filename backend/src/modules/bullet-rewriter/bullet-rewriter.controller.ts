import type { Request, Response } from "express";
import { getUuidParam } from "../../utils/http.js";
import { bulletRewriteRequestSchema, bulletRewriteResponseSchema, rewriteBullets } from "./bullet-rewriter.service.js";

export async function rewriteBulletsController(request: Request, response: Response): Promise<void> {
  const input = bulletRewriteRequestSchema.parse(request.body);
  response.json(bulletRewriteResponseSchema.parse(await rewriteBullets(getUuidParam(request.params.resumeId), input)));
}
