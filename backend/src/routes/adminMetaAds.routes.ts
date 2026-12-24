import { Router } from "express";
import { requireAuth } from "../middleware/requireAuth.js";
import { requirePermission } from "../middleware/requirePermission.js";
import {
  connectMetaAds,
  createMetaCampaign,
  createMetaCreative,
  createMetaExpense,
  deleteMetaCampaign,
  deleteMetaCreative,
  deleteMetaExpense,
  disconnectMetaAds,
  getMetaAdsLimits,
  getMetaAdsSettings,
  getMetaAdsSummary,
  listMetaCampaigns,
  listMetaCreatives,
  listMetaExpenses,
  syncAllPendingMetaExpenses,
  syncMetaAds,
  syncMetaExpense,
  updateMetaAdsLimits,
  updateMetaAdsSettings,
  updateMetaCampaign,
  updateMetaCampaignStatus,
  updateMetaCreative,
} from "../controllers/adminMetaAds.controller.js";

export const adminMetaAdsRoutes = Router();

adminMetaAdsRoutes.use(requireAuth);

adminMetaAdsRoutes.get(
  "/summary",
  requirePermission("marketing", "read"),
  getMetaAdsSummary,
);
adminMetaAdsRoutes.get(
  "/settings",
  requirePermission("marketing", "read"),
  getMetaAdsSettings,
);
adminMetaAdsRoutes.put(
  "/settings",
  requirePermission("marketing", "update"),
  updateMetaAdsSettings,
);
adminMetaAdsRoutes.post(
  "/connect",
  requirePermission("marketing", "update"),
  connectMetaAds,
);
adminMetaAdsRoutes.post(
  "/disconnect",
  requirePermission("marketing", "update"),
  disconnectMetaAds,
);
adminMetaAdsRoutes.post(
  "/sync",
  requirePermission("marketing", "update"),
  syncMetaAds,
);
adminMetaAdsRoutes.get(
  "/limits",
  requirePermission("marketing", "read"),
  getMetaAdsLimits,
);
adminMetaAdsRoutes.put(
  "/limits",
  requirePermission("marketing", "update"),
  updateMetaAdsLimits,
);
adminMetaAdsRoutes.get(
  "/campaigns",
  requirePermission("marketing", "read"),
  listMetaCampaigns,
);
adminMetaAdsRoutes.post(
  "/campaigns",
  requirePermission("marketing", "create"),
  createMetaCampaign,
);
adminMetaAdsRoutes.put(
  "/campaigns/:id",
  requirePermission("marketing", "update"),
  updateMetaCampaign,
);
adminMetaAdsRoutes.patch(
  "/campaigns/:id/status",
  requirePermission("marketing", "update"),
  updateMetaCampaignStatus,
);
adminMetaAdsRoutes.delete(
  "/campaigns/:id",
  requirePermission("marketing", "delete"),
  deleteMetaCampaign,
);
adminMetaAdsRoutes.get(
  "/creatives",
  requirePermission("marketing", "read"),
  listMetaCreatives,
);
adminMetaAdsRoutes.post(
  "/creatives",
  requirePermission("marketing", "create"),
  createMetaCreative,
);
adminMetaAdsRoutes.put(
  "/creatives/:id",
  requirePermission("marketing", "update"),
  updateMetaCreative,
);
adminMetaAdsRoutes.delete(
  "/creatives/:id",
  requirePermission("marketing", "delete"),
  deleteMetaCreative,
);
adminMetaAdsRoutes.get(
  "/expenses",
  requirePermission("marketing", "read"),
  listMetaExpenses,
);
adminMetaAdsRoutes.post(
  "/expenses",
  requirePermission("marketing", "create"),
  createMetaExpense,
);
adminMetaAdsRoutes.post(
  "/expenses/sync-pending",
  requirePermission("marketing", "update"),
  requirePermission("expenses", "create"),
  syncAllPendingMetaExpenses,
);
adminMetaAdsRoutes.post(
  "/expenses/:id/sync",
  requirePermission("marketing", "update"),
  requirePermission("expenses", "create"),
  syncMetaExpense,
);
adminMetaAdsRoutes.delete(
  "/expenses/:id",
  requirePermission("marketing", "delete"),
  deleteMetaExpense,
);

export default adminMetaAdsRoutes;
