import { Router } from "express";
import { getParserXrayController } from "./parser-xray.controller.js";

const router = Router();
router.get("/:resumeId", getParserXrayController);
export default router;
