import { Router } from "express";
import { validateBody } from "../../middleware/validation.middleware.js";
import { dreamJobRequestSchema } from "./role-matcher.service.js";
import { dreamJobController, matchRolesController, suggestRolesController } from "./role-matcher.controller.js";

const router = Router();
router.get("/suggest", suggestRolesController);
router.post("/:resumeId/match", matchRolesController);
router.post("/:resumeId/dream-job", validateBody(dreamJobRequestSchema), dreamJobController);
export default router;
