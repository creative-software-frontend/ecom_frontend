import { Router } from "express";
import { requireAuth } from "../middleware/requireAuth.js";
import { requirePermission } from "../middleware/requirePermission.js";
import { uploadScreenshot } from "../middleware/uploadScreenshot.js";
import {
  getShopRechargeBalance,
  listShopRecharges,
  submitRecharge,
} from "../controllers/adminRecharge.controller.js";
import { extractRechargeDetails } from "../controllers/rechargeExtract.controller.js";
import rateLimit from "express-rate-limit";

// OCR is CPU-heavy — cap at 10/minute per IP.
const ocrRateLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json({
      success: false,
      message: "Too many OCR requests. Please wait a minute.",
    });
  },
});

const router = Router();
router.use(requireAuth);

router.get(
  "/balance",
  requirePermission("settings", "read"),
  getShopRechargeBalance,
);
router.get("/", requirePermission("settings", "read"), listShopRecharges);
router.post("/", requirePermission("settings", "update"), submitRecharge);
router.post(
  "/extract",
  requirePermission("settings", "update"),
  ocrRateLimit,
  uploadScreenshot,
  extractRechargeDetails,
);

export default router;
