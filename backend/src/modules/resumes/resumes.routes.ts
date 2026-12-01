import { Router } from "express";
import { upload } from "../../middleware/upload.middleware.js";
import { deleteResumeController, getResumeController, getResumeFileController, listResumesController, simulateResumeScoreController, uploadResumeController } from "./resumes.controller.js";

const router = Router();
router.post("/upload", upload.single("resume"), uploadResumeController);
router.get("/", listResumesController);
router.get("/:id/file", getResumeFileController);
router.post("/:id/simulate-score", simulateResumeScoreController);
router.get("/:id", getResumeController);
router.delete("/:id", deleteResumeController);

export default router;
