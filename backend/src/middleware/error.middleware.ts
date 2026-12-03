import type { ErrorRequestHandler } from "express";
import multer from "multer";
import { HttpError, RequestValidationError } from "../utils/http.js";

export const errorMiddleware: ErrorRequestHandler = (error, _request, response, _next) => {
  if (error instanceof RequestValidationError) {
    response.status(400).json({ error: error.message, details: error.details });
    return;
  }
  if (error instanceof HttpError) {
    const code = "code" in error ? error.code : undefined;
    response.status(error.status).json(code ? { error: error.message, code } : { error: error.message });
    return;
  }
  if (error instanceof multer.MulterError) {
    response.status(error.code === "LIMIT_FILE_SIZE" ? 413 : 400).json({
      error: error.code === "LIMIT_FILE_SIZE"
        ? "Uploaded file exceeds the 4 MB limit."
        : "Invalid multipart upload request.",
    });
    return;
  }
  if (error instanceof SyntaxError && "body" in error) {
    response.status(400).json({ error: "Malformed JSON request body." });
    return;
  }
  if (typeof error === "object" && error !== null && "status" in error && error.status === 413) {
    response.status(413).json({ error: "Request body exceeds the 2 MB limit." });
    return;
  }
  if (response.headersSent) {
    _next(error);
    return;
  }
  console.error("Unhandled backend error.");
  response.status(500).json({ error: "An unexpected server error occurred." });
};
