import { Router } from "express";
import { validateBody } from "../../middleware/validation.middleware.js";
import { evaluateStressInterviewController, startStressInterviewController } from "./stress-interview.controller.js";
import { stressInterviewEvaluateRequestSchema, stressInterviewStartRequestSchema } from "./stress-interview.service.js";

const router = Router();
router.post("/:resumeId/start", validateBody(stressInterviewStartRequestSchema), startStressInterviewController);
router.post("/:resumeId/evaluate", validateBody(stressInterviewEvaluateRequestSchema), evaluateStressInterviewController);
export default router;
