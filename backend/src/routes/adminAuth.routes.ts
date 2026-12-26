import { Router } from "express";
import {
  getOtpPolicy,
  login,
  adminLogin,
  register,
  requestLoginOtp,
  requestRegistrationMobileVerification,
  verifyLoginOtp,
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
  loginOtpRequestRateLimit,
  loginOtpVerifyRateLimit,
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

const otpPolicyRateLimit = createRateLimiter({
  windowMs: 60_000,
  limit: 60,
  message: "Too many requests. Please try again later.",
});

// Public — no auth required
router.post("/login", loginRateLimit, login);
router.post("/admin/login", loginRateLimit, adminLogin);
router.post(
  "/login/otp/request-code",
  loginOtpRequestRateLimit,
  requestLoginOtp,
);
router.post("/login/otp/verify-code", loginOtpVerifyRateLimit, verifyLoginOtp);
router.post("/refresh", refreshRateLimit, refresh);
router.get("/otp-policy", otpPolicyRateLimit, getOtpPolicy);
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
