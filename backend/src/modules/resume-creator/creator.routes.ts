import { Router } from "express";
import multer from "multer";
import { MAX_DOCUMENT_UPLOAD_BYTES } from "../../../../shared/uploadLimits.js";
import { HttpError } from "../../utils/http.js";
import { validateBody } from "../../middleware/validation.middleware.js";
import {
  creatorExportRequestSchema,
  saveAndAnalyzeRequestSchema,
  scanUrlRequestSchema,
} from "./creator.service.js";
import {
  exportCreatorDraftController,
  saveAndAnalyzeDraftController,
  scanCreatorImageController,
  scanCreatorUrlController,
} from "./creator.controller.js";

const documentUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_DOCUMENT_UPLOAD_BYTES, files: 1 },
  fileFilter: (_request, file, callback) => {
    if (/\.doc$/iu.test(file.originalname)) {
      callback(new HttpError(422, "Legacy .doc format detected. Please save or export the file as .docx or .pdf and upload again."));
      return;
    }
    if (/\.(?:pdf|docx|png|jpe?g|webp)$/iu.test(file.originalname)) callback(null, true);
    else callback(new HttpError(400, "Supported scan formats are PDF, DOCX, PNG, JPG, JPEG, and WEBP."));
  },
});
const router = Router();

router.post("/scan-image", documentUpload.single("image"), scanCreatorImageController);
router.post("/scan-url", validateBody(scanUrlRequestSchema), scanCreatorUrlController);
router.post("/export", validateBody(creatorExportRequestSchema), exportCreatorDraftController);
router.post("/save-and-analyze", validateBody(saveAndAnalyzeRequestSchema), saveAndAnalyzeDraftController);

export default router;
