import { Router } from "express";
import { validateBody } from "../../middleware/validation.middleware.js";
import { rewriteBulletsController } from "./bullet-rewriter.controller.js";
import { bulletRewriteRequestSchema } from "./bullet-rewriter.service.js";

const router = Router();
router.post("/:resumeId/rewrite", validateBody(bulletRewriteRequestSchema), rewriteBulletsController);
export default router;
