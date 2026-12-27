import { Router } from "express";
import {
  generateShopApiKey,
  getShopApiKey,
  getStoreSettings,
  revokeShopApiKey,
  updateStoreSettings,
} from "../controllers/adminStoreSettings.controller.js";
import {
  getStorefrontSettings,
  updateStorefrontSettings,
} from "../controllers/adminStorefrontSettings.controller.js";
import {
  getOrderSettings,
  updateOrderSettings,
} from "../controllers/adminOrderSettings.controller.js";
import {
  getMarketingSettings,
  updateMarketingSettings,
} from "../controllers/adminMarketingSettings.controller.js";
import {
  getCourierSettings,
  updateCourierSettings,
} from "../controllers/adminCourierSettings.controller.js";
import {
  disconnectCourierAccount,
  listCourierAccounts,
  testCourierAccount,
  toggleCourierAccount,
  toggleCourierSandbox,
  upsertCourierAccount,
} from "../controllers/adminCourierAccount.controller.js";
import {
  disconnectSmsGateway,
  getSmsGateway,
  listSmsLogs,
  testSmsGateway,
  toggleSmsGateway,
  updateSmsMode,
  upsertSmsGateway,
} from "../controllers/adminSmsGateway.controller.js";
import {
  broadcastSmsCampaign,
  getSmsAudience,
} from "../controllers/adminSmsCampaign.controller.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { requirePermission } from "../middleware/requirePermission.js";
import {
  createSmsTemplate,
  deleteSmsTemplate,
  listSmsTemplates,
  updateSmsTemplate,
} from "../controllers/smsTemplate.controller.js";

const router = Router();
router.use(requireAuth);

// Store settings
router.get("/store", requirePermission("settings", "read"), getStoreSettings);
router.put("/store", requirePermission("settings", "update"), updateStoreSettings);

// External Shop API key (hash-only storage; raw key returned once on generate)
router.get("/api-key", requirePermission("settings", "read"), getShopApiKey);
router.post("/api-key", requirePermission("settings", "update"), generateShopApiKey);
router.delete(
  "/api-key",
  requirePermission("settings", "update"),
  revokeShopApiKey
);

// Storefront settings
router.get("/storefront", requirePermission("settings", "read"), getStorefrontSettings);
router.put(
  "/storefront",
  requirePermission("settings", "update"),
  updateStorefrontSettings
);

// Order settings
router.get("/orders", requirePermission("settings", "read"), getOrderSettings);
router.put("/orders", requirePermission("settings", "update"), updateOrderSettings);

// Marketing settings
router.get(
  "/marketing",
  requirePermission("marketing", "read"),
  getMarketingSettings
);
router.put(
  "/marketing",
  requirePermission("marketing", "update"),
  updateMarketingSettings
);

// Courier settings
router.get("/courier", requirePermission("courier", "read"), getCourierSettings);
router.put("/courier", requirePermission("courier", "update"), updateCourierSettings);

// Courier accounts (per-shop encrypted credentials)
router.get("/courier/accounts", requirePermission("courier", "read"), listCourierAccounts);
router.put(
  "/courier/accounts/:slug",
  requirePermission("courier", "update"),
  upsertCourierAccount
);
router.patch(
  "/courier/accounts/:slug/toggle",
  requirePermission("courier", "update"),
  toggleCourierAccount
);
router.patch(
  "/courier/accounts/:slug/sandbox",
  requirePermission("courier", "update"),
  toggleCourierSandbox
);
router.post(
  "/courier/accounts/:slug/test",
  requirePermission("courier", "update"),
  testCourierAccount
);
router.delete(
  "/courier/accounts/:slug/credentials",
  requirePermission("courier", "delete"),
  disconnectCourierAccount
);

// SMS templates
router.get("/sms/templates", requirePermission("settings", "read"), listSmsTemplates);
router.post("/sms/templates", requirePermission("settings", "create"), createSmsTemplate);
router.put("/sms/templates/:id", requirePermission("settings", "update"), updateSmsTemplate);
router.delete("/sms/templates/:id", requirePermission("settings", "delete"), deleteSmsTemplate);

// SMS log history (shop-scoped, never exposes credentials)
router.get("/sms/logs", requirePermission("settings", "read"), listSmsLogs);

// SMS campaign audience + broadcast (shop-scoped)
router.get(
  "/sms/campaign/audience",
  requirePermission("settings", "read"),
  getSmsAudience
);
router.post(
  "/sms/campaign/broadcast",
  requirePermission("settings", "update"),
  broadcastSmsCampaign
);

// Custom HTTP REST SMS gateway (shop-scoped, encrypted credentials)
router.get(
  "/sms/gateway",
  requirePermission("settings", "read"),
  getSmsGateway
);
router.put(
  "/sms/gateway",
  requirePermission("settings", "update"),
  upsertSmsGateway
);
router.patch(
  "/sms/gateway/toggle",
  requirePermission("settings", "update"),
  toggleSmsGateway
);
router.patch(
  "/sms/gateway/mode",
  requirePermission("settings", "update"),
  updateSmsMode
);
router.post(
  "/sms/gateway/test",
  requirePermission("settings", "update"),
  testSmsGateway
);
router.delete(
  "/sms/gateway/credentials",
  requirePermission("settings", "delete"),
  disconnectSmsGateway
);

export default router;
