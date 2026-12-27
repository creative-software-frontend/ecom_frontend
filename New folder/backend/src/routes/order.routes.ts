import { Router } from "express";
import {
  createOrder,
  validatePublicCoupon,
} from "../controllers/order.controller.js";
import { createRateLimiter } from "../lib/rateLimit.js";

const router = Router();

const publicOrderRateLimit = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  message: "Too many orders placed. Please try again later.",
});

const publicCouponRateLimit = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  message: "Too many coupon checks. Please try again later.",
});

router.post("/validate-coupon", publicCouponRateLimit, validatePublicCoupon);
router.post("/", publicOrderRateLimit, createOrder);

export default router;
