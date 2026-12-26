import { Router } from "express";
import {
  completeOAuthSession,
  getOAuthProviders,
  getOAuthSession,
  handleMetaOAuthCallback,
  handleTikTokOAuthCallback,
  startOAuth,
} from "../controllers/adminAutomationOAuth.controller.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { requirePermission } from "../middleware/requirePermission.js";

export const adminAutomationOAuthRoutes = Router();

adminAutomationOAuthRoutes.get(
  "/providers",
  requireAuth,
  requirePermission("marketing", "read"),
  getOAuthProviders,
);

adminAutomationOAuthRoutes.post(
  "/start",
  requireAuth,
  requirePermission("marketing", "update"),
  startOAuth,
);

// OAuth provider redirects carry the admin_token cookie; no requireAuth here.
adminAutomationOAuthRoutes.get("/meta/callback", handleMetaOAuthCallback);
adminAutomationOAuthRoutes.get("/tiktok/callback", handleTikTokOAuthCallback);

adminAutomationOAuthRoutes.get(
  "/sessions/:id",
  requireAuth,
  requirePermission("marketing", "read"),
  getOAuthSession,
);

adminAutomationOAuthRoutes.post(
  "/sessions/:id/complete",
  requireAuth,
  requirePermission("marketing", "update"),
  completeOAuthSession,
);

export default adminAutomationOAuthRoutes;
