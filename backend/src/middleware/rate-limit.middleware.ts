import { rateLimit } from "express-rate-limit";

const windowMs = 15 * 60 * 1000;

function createRateLimiter(limit: number) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (_request, response) => {
      response.status(429).json({ error: "Too many requests. Please try again later." });
    },
  });
}

export const apiRateLimit = createRateLimiter(900);
export const analysisRateLimit = createRateLimiter(180);
export const uploadRateLimit = createRateLimiter(90);
export const externalFetchRateLimit = createRateLimiter(30);
