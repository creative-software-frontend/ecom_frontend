import type { NextFunction, Request, Response } from "express";
import multer, { MulterError } from "multer";

/**
 * Memory storage — screenshot lives in memory during OCR, then discarded.
 * No disk write, no persistence — that's the recharge-submission step later.
 */
const MAX_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_SIZE_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    const allowed = ["image/jpeg", "image/png", "image/webp"];
    if (!allowed.includes(file.mimetype)) {
      return cb(new Error("Only JPEG, PNG, or WebP images are allowed."));
    }
    cb(null, true);
  },
}).single("screenshot");

/** Translate multer errors into the API's JSON envelope — never an HTML 500. */
export function uploadScreenshot(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  upload(req, res, (error: unknown) => {
    if (!error) {
      return next();
    }

    if (error instanceof MulterError && error.code === "LIMIT_FILE_SIZE") {
      return res.status(413).json({
        success: false,
        message: "Screenshot must be 5 MB or smaller.",
      });
    }

    const message =
      error instanceof Error && error.message
        ? error.message
        : "Invalid screenshot upload.";
    return res.status(422).json({ success: false, message });
  });
}
