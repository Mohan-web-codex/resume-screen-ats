import { Router } from "express";
import { upload } from "../../middleware/upload.middleware.js";
import { asyncHandler } from "../../middleware/async-handler.js";
import { validateBody } from "../../middleware/validation.middleware.js";
import {
  deleteProfileVaultController,
  enrichFromFileController,
  evaluateProfileController,
  fromResumeController,
  getProfileVaultController,
  saveProfileVaultController,
  syncProfileToResumeController,
} from "./profile.controller.js";
import {
  evaluateProfileRequestSchema,
  fromResumeRequestSchema,
  syncProfileRequestSchema,
  vaultSaveRequestSchema,
} from "./profile.schema.js";

const router = Router();

router.post("/from-resume/:resumeId", validateBody(fromResumeRequestSchema), asyncHandler(fromResumeController));
router.post("/enrich-from-file", upload.single("file"), asyncHandler(enrichFromFileController));
router.post("/evaluate", validateBody(evaluateProfileRequestSchema), asyncHandler(evaluateProfileController));
router.post("/sync-to-resume", validateBody(syncProfileRequestSchema), asyncHandler(syncProfileToResumeController));
router.put("/vault/:profileId", validateBody(vaultSaveRequestSchema), asyncHandler(saveProfileVaultController));
router.get("/vault/:profileId", asyncHandler(getProfileVaultController));
router.delete("/vault/:profileId", asyncHandler(deleteProfileVaultController));

export default router;
