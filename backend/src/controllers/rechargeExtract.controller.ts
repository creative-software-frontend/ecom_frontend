import type { Request, Response } from "express";
import sharp from "sharp";
import { IS_PRODUCTION } from "../config/env.js";
import { runOcr } from "../lib/ocr.js";
import { parseOcrText } from "../lib/ocrParser.js";

/**
 * POST /api/shop/recharge/extract
 * Body: multipart/form-data with field "screenshot"
 * Response: { trxId, account, amount, confidence, rawText? }
 *
 * Does NOT save anything. Stateless — extract → return → discard.
 */
export async function extractRechargeDetails(req: Request, res: Response) {
  if (!req.user?.shopId) {
    return res.status(403).json({
      success: false,
      message:
        "Shop-scoped endpoint. Super admins cannot extract shop recharge screenshots here.",
    });
  }

  if (!req.file) {
    return res
      .status(400)
      .json({ success: false, message: "No screenshot uploaded." });
  }

  try {
    const metadata = await sharp(req.file.buffer).metadata();
    if (
      typeof metadata.width !== "number" ||
      typeof metadata.height !== "number" ||
      metadata.width <= 0 ||
      metadata.height <= 0
    ) {
      return res.status(422).json({
        success: false,
        message: "Invalid or corrupted image file.",
      });
    }
  } catch {
    return res.status(422).json({
      success: false,
      message: "Invalid or corrupted image file.",
    });
  }

  try {
    const rawText = await runOcr(req.file.buffer);
    const result = parseOcrText(rawText);

    return res.json({
      success: true,
      data: {
        trxId: result.trxId,
        account: result.account,
        amount: result.amount,
        confidence: result.confidence,
        ...(!IS_PRODUCTION && { rawText: result.rawText }),
      },
    });
  } catch (error) {
    console.error("OCR extraction failed:", error);
    const message =
      error instanceof Error && error.message === "OCR timed out"
        ? "Screenshot took too long to process. Please try a smaller image."
        : "Failed to read screenshot. Please enter details manually.";
    return res.status(500).json({ success: false, message });
  }
}
