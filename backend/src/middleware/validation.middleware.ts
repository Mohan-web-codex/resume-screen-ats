import type { RequestHandler } from "express";
import type { ZodType } from "zod";
import { RequestValidationError } from "../utils/http.js";

export function validateBody(schema: ZodType): RequestHandler {
  return (request, _response, next) => {
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) {
      next(new RequestValidationError(parsed.error.flatten()));
      return;
    }
    request.body = parsed.data;
    next();
  };
}

