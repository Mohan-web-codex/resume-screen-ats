import cors from "cors";
import compression from "compression";
import express from "express";
import helmet from "helmet";
import { allowedFrontendOrigins } from "./config/env.js";
import { databaseMode, storageMode } from "./config/db.js";
import { errorMiddleware } from "./middleware/error.middleware.js";
import { HttpError } from "./utils/http.js";
import {
  analysisRateLimit,
  apiRateLimit,
  externalFetchRateLimit,
  uploadRateLimit,
} from "./middleware/rate-limit.middleware.js";
import { executionMode } from "./config/llm.js";
import bulletRewriterRoutes from "./modules/bullet-rewriter/bullet-rewriter.routes.js";
import parserXrayRoutes from "./modules/parser-xray/parser-xray.routes.js";
import recruiterScanRoutes from "./modules/recruiter-scan/recruiter-scan.routes.js";
import resumesRoutes from "./modules/resumes/resumes.routes.js";
import roleMatcherRoutes from "./modules/role-matcher/role-matcher.routes.js";
import skillProjectsRoutes from "./modules/skill-projects/skill-projects.routes.js";
import stressInterviewRoutes from "./modules/stress-interview/stress-interview.routes.js";
import resumeCreatorRoutes from "./modules/resume-creator/creator.routes.js";
import careerProfileRoutes from "./modules/career-profile/profile.routes.js";

export const app = express();

const isDevelopment = process.env.NODE_ENV !== "production";

app.set("trust proxy", isDevelopment ? false : 1);
app.use(helmet());
app.use(cors({
  origin: (origin, callback) => {
    const normalizedOrigin = origin?.replace(/\/+$/u, "");
    const isLocalDevelopmentOrigin = isDevelopment &&
      /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/u.test(normalizedOrigin ?? "");
    if (!normalizedOrigin || allowedFrontendOrigins.includes(normalizedOrigin) || isLocalDevelopmentOrigin) {
      callback(null, true);
      return;
    }
    callback(new HttpError(403, "Origin is not allowed by CORS."));
  },
}));
app.use(compression());
app.use((request, response, next) => {
  const startedAt = process.hrtime.bigint();
  response.once("finish", () => {
    const elapsedMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    console.info(`${request.method} ${request.path} ${response.statusCode} ${elapsedMs.toFixed(1)}ms`);
  });
  next();
});

app.get("/api/health", (_request, response) => {
  response.status(200).json({
    status: "ok",
    timestamp: new Date().toISOString(),
    databaseMode,
    storageMode,
    executionMode,
  });
});
app.use("/api", apiRateLimit);
app.use("/api/resumes/upload", uploadRateLimit);
app.use("/api/profile/enrich-from-file", uploadRateLimit);
app.use("/api/creator/scan-image", uploadRateLimit);
app.use("/api/creator/scan-url", externalFetchRateLimit);
app.use("/api/parser-xray", analysisRateLimit);
app.use("/api/role-matcher", analysisRateLimit);
app.use("/api/skill-projects", analysisRateLimit);
app.use("/api/bullet-rewriter", analysisRateLimit);
app.use("/api/stress-interview", analysisRateLimit);
app.use("/api/recruiter-scan", analysisRateLimit);
app.use("/api/creator", analysisRateLimit);
app.use("/api/profile/from-resume", analysisRateLimit);
app.use("/api/profile/enrich-from-file", analysisRateLimit);
app.use(express.json({ limit: "2mb" }));
app.use("/api/resumes", resumesRoutes);
app.use("/api/parser-xray", parserXrayRoutes);
app.use("/api/role-matcher", roleMatcherRoutes);
app.use("/api/skill-projects", skillProjectsRoutes);
app.use("/api/bullet-rewriter", bulletRewriterRoutes);
app.use("/api/stress-interview", stressInterviewRoutes);
app.use("/api/recruiter-scan", recruiterScanRoutes);
app.use("/api/creator", resumeCreatorRoutes);
app.use("/api/profile", careerProfileRoutes);

app.use((_request, response) => {
  response.status(404).json({ error: "Route not found." });
});
app.use(errorMiddleware);
