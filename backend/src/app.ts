import cors from "cors";
import express from "express";
import { env } from "./config/env.js";
import { databaseMode } from "./config/db.js";
import { errorMiddleware } from "./middleware/error.middleware.js";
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

app.use(cors({
  origin: (origin, callback) => {
    const isLocalDevelopmentOrigin = isDevelopment &&
      /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/u.test(origin ?? "");
    if (!origin || origin === env.FRONTEND_URL || isLocalDevelopmentOrigin) {
      callback(null, true);
      return;
    }
    callback(new Error("Origin is not allowed by CORS."));
  },
}));
app.use((request, response, next) => {
  const startedAt = process.hrtime.bigint();
  response.once("finish", () => {
    const elapsedMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    console.info(`${request.method} ${request.originalUrl} ${response.statusCode} ${elapsedMs.toFixed(1)}ms`);
  });
  next();
});
app.use(express.json({ limit: "2mb" }));

app.get("/api/health", (_request, response) => {
  response.status(200).json({
    status: "ok",
    timestamp: new Date().toISOString(),
    databaseMode,
    executionMode,
  });
});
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
