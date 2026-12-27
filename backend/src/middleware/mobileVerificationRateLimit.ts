import {
  createRateLimiter,
  REGISTRATION_WINDOW_MS,
} from "../lib/rateLimit.js";

const verificationRateLimitMessage = "Too many verification attempts, try again later";

export const registrationOtpRequestRateLimit = createRateLimiter({
  windowMs: REGISTRATION_WINDOW_MS,
  limit: 3,
  message: verificationRateLimitMessage,
  includeRetryAfter: true,
});

export const registrationOtpVerifyRateLimit = createRateLimiter({
  windowMs: REGISTRATION_WINDOW_MS,
  limit: 10,
  message: verificationRateLimitMessage,
  includeRetryAfter: true,
});

/** Login OTPs have their own budgets so registration traffic can't starve them. */
const LOGIN_OTP_WINDOW_MS = 15 * 60 * 1000;

export const loginOtpRequestRateLimit = createRateLimiter({
  windowMs: LOGIN_OTP_WINDOW_MS,
  limit: 5,
  message: verificationRateLimitMessage,
  includeRetryAfter: true,
});

export const loginOtpVerifyRateLimit = createRateLimiter({
  windowMs: LOGIN_OTP_WINDOW_MS,
  limit: 10,
  message: verificationRateLimitMessage,
  includeRetryAfter: true,
});
