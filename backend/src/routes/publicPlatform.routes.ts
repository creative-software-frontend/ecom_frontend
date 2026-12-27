import { Router } from "express";
import { getPublicCompanyInfo } from "../controllers/platformSettings.controller.js";
import { submitDemoRequest } from "../controllers/demoRequest.controller.js";
import { createRateLimiter } from "../lib/rateLimit.js";

const router = Router();

/** 5 submissions per 15 minutes per IP — shared key for the public form. */
export const demoRequestRateLimit = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  message: "Too many demo requests. Please try again later.",
});

router.get("/company-info", getPublicCompanyInfo);
router.post("/demo-requests", demoRequestRateLimit, submitDemoRequest);

export default router;
