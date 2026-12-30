import { Router } from "express";
import {
  listUsers,
  createUser,
  updateUser,
  deleteUser,
  resetUserPassword,
} from "../controllers/adminUser.controller.js";
import {
  listRoles,
  createRole,
  updateRole,
  deleteRole,
} from "../controllers/adminRole.controller.js";
import {
  listShops,
  createShop,
  updateShop,
} from "../controllers/adminShop.controller.js";
import {
  listAuditFilterOptions,
  listAuditLogs,
} from "../controllers/adminAudit.controller.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { requireSuperAdmin } from "../middleware/requireSuperAdmin.js";
import {
  getSuperAdminDashboard,
  getSuperAdminShopSummary,
} from "../controllers/adminSuperDashboard.controller.js";
import { getSuperAdminSidebarStats } from "../controllers/adminSuperSidebarStats.controller.js";
import { getShopCatalogOptions } from "../controllers/adminSuperCatalog.controller.js";
import {
  createGlobalBrand,
  createGlobalCategory,
  createGlobalSection,
  deleteGlobalBrand,
  deleteGlobalCategory,
  deleteGlobalSection,
  listGlobalBrands,
  listGlobalCategories,
  listGlobalSections,
  updateGlobalBrand,
  updateGlobalCategory,
  updateGlobalSection,
} from "../controllers/adminSuperGlobalCatalog.controller.js";
import {
  getShopMarketingSettings,
  getShopSmsGateway,
  listShopCourierAccounts,
  setShopCourierLock,
  setShopMarketingLock,
  setShopSmsGatewayLock,
} from "../controllers/adminSuperShopCourier.controller.js";
import adminSuperProductRoutes from "./adminSuperProduct.routes.js";
import adminSuperOrderRoutes from "./adminSuperOrder.routes.js";
import adminSuperNewsRoutes from "./adminSuperNews.routes.js";
import adminSuperSupportRoutes from "./adminSuperSupport.routes.js";
import adminSuperOwnershipRoutes from "./adminSuperOwnership.routes.js";
import {
  approveRecharge,
  listSuperRecharges,
  rejectRecharge,
  updateRechargeAmount,
} from "../controllers/adminSuperRecharge.controller.js";
import {
  getSuperCompanyInfo,
  updateSuperCompanyInfo,
} from "../controllers/platformSettings.controller.js";
import {
  disconnectPlatformSmsGateway,
  getPlatformSmsGateway,
  testPlatformSmsGateway,
  togglePlatformSmsGateway,
  updatePlatformOtpSettings,
  upsertPlatformSmsGateway,
} from "../controllers/adminSuperSmsGateway.controller.js";
import {
  deleteSuperDemoRequest,
  listSuperDemoRequests,
  updateSuperDemoRequest,
} from "../controllers/demoRequest.controller.js";
import {
  disconnectPlatformOAuthProvider,
  getPlatformOAuthConfig,
  updatePlatformOAuthConfig,
} from "../controllers/adminSuperOAuthConfig.controller.js";

const router = Router();
const rechargeRouter = Router();

rechargeRouter.get("/", listSuperRecharges);
rechargeRouter.patch("/:id/amount", updateRechargeAmount);
rechargeRouter.post("/:id/approve", approveRecharge);
rechargeRouter.post("/:id/reject", rejectRecharge);

// Everything under /api/admin/super requires both auth AND super_admin role.
router.use(requireAuth);
router.use(requireSuperAdmin);

// Dashboard
router.get("/dashboard", getSuperAdminDashboard);

// Sidebar stats — badge counts
router.get("/sidebar-stats", getSuperAdminSidebarStats);

// Users
router.get("/users", listUsers);
router.post("/users", createUser);
router.patch("/users/:id", updateUser);
router.patch("/users/:id/password", resetUserPassword);
router.delete("/users/:id", deleteUser);

// Roles
router.get("/roles", listRoles);
router.post("/roles", createRole);
router.patch("/roles/:id", updateRole);
router.delete("/roles/:id", deleteRole);

// Shops
router.get("/shops/summary", getSuperAdminShopSummary);
router.get("/shops", listShops);
router.post("/shops", createShop);
router.patch("/shops/:id", updateShop);

// Catalog options for the super-admin product form (global taxonomy + shop variants)
router.get("/shops/:id/catalog-options", getShopCatalogOptions);

// Global catalog taxonomy — Super Admin only
router.get("/brands", listGlobalBrands);
router.post("/brands", createGlobalBrand);
router.put("/brands/:id", updateGlobalBrand);
router.delete("/brands/:id", deleteGlobalBrand);

router.get("/categories", listGlobalCategories);
router.post("/categories", createGlobalCategory);
router.put("/categories/:id", updateGlobalCategory);
router.delete("/categories/:id", deleteGlobalCategory);

router.get("/sections", listGlobalSections);
router.post("/sections", createGlobalSection);
router.put("/sections/:id", updateGlobalSection);
router.delete("/sections/:id", deleteGlobalSection);

// Platform-controlled courier credential locks (no secrets in responses)
router.get("/shops/:id/courier-accounts", listShopCourierAccounts);
router.patch("/shops/:id/courier-accounts/:slug/lock", setShopCourierLock);

// Platform-controlled SMS gateway credential locks
router.get("/shops/:id/sms-gateway", getShopSmsGateway);
router.patch("/shops/:id/sms-gateway/lock", setShopSmsGatewayLock);

// Platform-controlled marketing credential locks
router.get("/shops/:id/marketing", getShopMarketingSettings);
router.patch("/shops/:id/marketing/lock", setShopMarketingLock);

// Products
router.use("/products", adminSuperProductRoutes);

// Orders
router.use("/orders", adminSuperOrderRoutes);

// News & announcements
router.use("/news", adminSuperNewsRoutes);

// Support inbox
router.use("/support", adminSuperSupportRoutes);

// Shop ownership KYC — private documents, approve / reject
router.use("/ownership", adminSuperOwnershipRoutes);

// Shop recharge requests — list, adjust, approve, reject
router.use("/recharges", rechargeRouter);

// Demo requests — homepage leads
router.get("/demo-requests", listSuperDemoRequests);
router.patch("/demo-requests/:id", updateSuperDemoRequest);
router.delete("/demo-requests/:id", deleteSuperDemoRequest);

// Audit log — list + toolbar filter options (users/shops/actions)
router.get("/audit/options", listAuditFilterOptions);
router.get("/audit", listAuditLogs);

// Platform settings — company information (public read via /api/public/company-info)
router.get("/company-info", getSuperCompanyInfo);
router.put("/company-info", updateSuperCompanyInfo);

// Platform SMS gateway — singleton, Super Admin only (never shop-scoped)
router.get("/sms-gateway", getPlatformSmsGateway);
router.put("/sms-gateway", upsertPlatformSmsGateway);
router.patch("/sms-gateway/toggle", togglePlatformSmsGateway);
router.patch("/sms-gateway/otp-settings", updatePlatformOtpSettings);
router.post("/sms-gateway/test", testPlatformSmsGateway);
router.delete("/sms-gateway", disconnectPlatformSmsGateway);

// Platform OAuth App configuration — singleton, Super Admin only
router.get("/oauth-config", getPlatformOAuthConfig);
router.put("/oauth-config", updatePlatformOAuthConfig);
router.delete("/oauth-config/:provider", disconnectPlatformOAuthProvider);

export default router;
