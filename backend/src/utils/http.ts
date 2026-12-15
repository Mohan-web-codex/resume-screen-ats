import { z } from "zod";

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code?: string,
  ) {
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

export class ProfileLockedError extends HttpError {
  public readonly code = "PROFILE_LOCKED";

  constructor() {
    super(401, "Profile PIN required or invalid");
    this.name = "ProfileLockedError";
  }
}

export function getUuidParam(value: unknown): string {
  const parsed = z.string().uuid().safeParse(value);
  if (!parsed.success) throw new HttpError(400, "Invalid resource ID.");
  return parsed.data;
}
