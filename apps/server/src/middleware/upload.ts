import { ATTACHMENT_LIMITS } from "@repo/types";
import multer from "multer";
import { BAD_REQUEST } from "../constants/http";
import { AppError } from "../utils/errors/appError";

/*
  CV upload: one PDF, kept in memory (Buffer on req.file) and never written to disk or stored —
  only the extracted text and the facts the user confirms are saved.
 */
export const cvUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024, files: 1 },
    fileFilter: (_req, file, cb) => {
        if (file.mimetype === "application/pdf") cb(null, true);
        else cb(new AppError(BAD_REQUEST, `Upload your CV as a PDF ("${file.originalname}" is ${file.mimetype || "an unknown type"})`));
    },
});

/*
  Email attachments: up to 9 files, each under 1 MB, held in memory. Their type is decided later from
  the file name and its first bytes (services/attachment.service.ts), not from the browser's claim.
 */
export const attachmentUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: ATTACHMENT_LIMITS.maxFileBytes - 1, files: ATTACHMENT_LIMITS.maxFiles },
});
