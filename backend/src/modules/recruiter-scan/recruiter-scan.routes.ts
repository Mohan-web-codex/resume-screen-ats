import { Router } from "express";
import { getRecruiterScanController } from "./recruiter-scan.controller.js";

const router = Router();
router.get("/:resumeId", getRecruiterScanController);
export default router;
