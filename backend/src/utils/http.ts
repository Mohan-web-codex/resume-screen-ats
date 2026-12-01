import { z } from "zod";

export class HttpError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = "HttpError";
  }
}

export class RequestValidationError extends HttpError {
  constructor(public readonly details: unknown) {
    super(400, "Request validation failed.");
    this.name = "RequestValidationError";
  }
}

export function getUuidParam(value: unknown): string {
  const parsed = z.string().uuid().safeParse(value);
  if (!parsed.success) throw new HttpError(400, "Invalid resource ID.");
  return parsed.data;
}
