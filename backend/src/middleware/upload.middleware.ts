import multer from "multer";
import { MAX_DOCUMENT_UPLOAD_BYTES } from "../../../shared/uploadLimits.js";
import { HttpError } from "../utils/http.js";

export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_DOCUMENT_UPLOAD_BYTES, files: 1 },
  fileFilter: (_request, file, callback) => {
    const supported = /\.(?:pdf|docx|png|jpe?g|webp)$/iu.test(file.originalname);
    if (supported) callback(null, true);
    else callback(new HttpError(400, "Supported resume formats are PDF, DOCX, PNG, JPG, JPEG, and WEBP."));
  },
});
