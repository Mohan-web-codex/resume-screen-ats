import { Router } from "express";
import { validateBody } from "../../middleware/validation.middleware.js";
import { generateSkillProjectsController, listSkillProjectsController } from "./skill-projects.controller.js";
import { skillProjectRequestSchema } from "./skill-projects.service.js";

const router = Router();
router.post("/:resumeId/generate", validateBody(skillProjectRequestSchema), generateSkillProjectsController);
router.get("/:resumeId", listSkillProjectsController);
export default router;
