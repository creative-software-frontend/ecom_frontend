import { Router } from "express";
import {
  createExternalOrder,
  getExternalLandingPage,
  listExternalLandingPages,
  listExternalProducts,
} from "../controllers/externalShopApi.controller.js";
import { createRateLimiter } from "../lib/rateLimit.js";
import { requireShopApiKey } from "../middleware/requireShopApiKey.js";

const router = Router({ mergeParams: true });

const externalApiLimiter = createRateLimiter({
  windowMs: 60_000,
  limit: 120,
  message: "Too many requests. Please try again later.",
});

router.use(externalApiLimiter);
router.use(requireShopApiKey);

// Both plural and singular paths are supported for integrator convenience.
router.get("/products", listExternalProducts);
router.get("/product", listExternalProducts);
router.get("/landing-pages", listExternalLandingPages);
router.get("/landing-page", listExternalLandingPages);
router.get("/landing-pages/:landingRef", getExternalLandingPage);
router.get("/landing-page/:landingRef", getExternalLandingPage);
router.post("/orders", createExternalOrder);
router.post("/order", createExternalOrder);

export default router;
