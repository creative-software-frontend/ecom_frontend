import { Router } from "express";
import {
  login,
  register,
  requestRegistrationMobileVerification,
  verifyRegistrationMobile,
  refresh,
  logout,
  me,
  updateProfile,
} from "../controllers/adminAuth.controller.js";
import { changePassword } from "../controllers/adminSettings.controller.js";
import { createRateLimiter } from "../lib/rateLimit.js";
import {
  loginRateLimit,
  registrationRateLimit,
} from "../middleware/loginRateLimit.js";
import {
  registrationOtpRequestRateLimit,
  registrationOtpVerifyRateLimit,
} from "../middleware/mobileVerificationRateLimit.js";
import { requireAuth } from "../middleware/requireAuth.js";

const router = Router();

const refreshRateLimit = createRateLimiter({
  windowMs: 60_000,
  limit: 30,
  message: "Too many refresh requests. Please try again later.",
});

// Public — no auth required
router.post("/login", loginRateLimit, login);
router.post("/refresh", refreshRateLimit, refresh);
router.post(
  "/register/mobile/request-code",
  registrationOtpRequestRateLimit,
  requestRegistrationMobileVerification,
);
router.post(
  "/register/mobile/verify-code",
  registrationOtpVerifyRateLimit,
  verifyRegistrationMobile,
);
router.post("/register", registrationRateLimit, register);
router.post("/logout", logout);

// Authenticated — same user, any role
router.get("/me", requireAuth, me);
router.put("/profile", requireAuth, updateProfile);
router.put("/password", requireAuth, changePassword);

export default router;
