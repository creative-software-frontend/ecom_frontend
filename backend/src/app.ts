import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import path from "node:path";

import { CORS_ORIGINS, IS_PRODUCTION, TRUST_PROXY } from "./config/env.js";
import { csrfOriginGuard } from "./middleware/csrfOrigin.js";
import productRoutes from "./routes/product.routes.js";
import publicStorefrontRoutes from "./routes/publicStorefront.routes.js";
import publicPlatformRoutes from "./routes/publicPlatform.routes.js";
import orderRoutes from "./routes/order.routes.js";
import externalShopApiRoutes from "./routes/externalShopApi.routes.js";
import adminAuthRoutes from "./routes/adminAuth.routes.js";
import adminProductRoutes from "./routes/adminProduct.routes.js";
import adminSettingsRoutes from "./routes/adminSettings.routes.js";
import adminOrderRoutes from "./routes/adminOrder.routes.js";
import adminCourierLocationRoutes from "./routes/adminCourierLocation.routes.js";
import adminCouponRoutes from "./routes/adminCoupon.routes.js";
import adminPageRoutes from "./routes/adminPage.routes.js";
import adminLandingPageRoutes from "./routes/adminLandingPage.routes.js";
import adminBrandRoutes from "./routes/adminBrand.routes.js";
import adminCategoryRoutes from "./routes/adminCategory.routes.js";
import adminSectionRoutes from "./routes/adminSection.routes.js";
import adminVariantRoutes from "./routes/adminVariant.routes.js";
import adminDashboardRoutes from "./routes/adminDashboard.routes.js";
import adminCustomerRoutes from "./routes/adminCustomer.routes.js";
import adminReportRoutes from "./routes/adminReport.routes.js";
import adminSuperRoutes from "./routes/adminSuper.routes.js";
import adminSidebarStatsRoutes from "./routes/adminSidebarStats.routes.js";
import rechargeRoutes from "./routes/recharge.routes.js";
import uploadRoutes from "./routes/upload.routes.js";
import adminShopUserRoutes from "./routes/adminShopUser.routes.js";
import adminNewsRoutes from "./routes/adminNews.routes.js";
import adminSupportRoutes from "./routes/adminSupport.routes.js";
import adminExpenseRoutes from "./routes/adminExpense.routes.js";
import adminOwnershipRoutes from "./routes/adminOwnership.routes.js";
import adminAiStudioRoutes from "./routes/adminAiStudio.routes.js";
import adminMetaAdsRoutes from "./routes/adminMetaAds.routes.js";
import adminInboxRoutes from "./routes/adminInbox.routes.js";
import adminAutomationOAuthRoutes from "./routes/adminAutomationOAuth.routes.js";

export const app = express();

if (TRUST_PROXY !== false) {
  app.set("trust proxy", TRUST_PROXY);
}

app.disable("x-powered-by");
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
    hsts: IS_PRODUCTION,
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: [
          "'self'",
          "https://connect.facebook.net",
          "https://www.googletagmanager.com",
          "https://analytics.tiktok.com",
        ],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", "data:", "blob:", "https:"],
        fontSrc: ["'self'", "data:", "https:"],
        connectSrc: [
          "'self'",
          ...CORS_ORIGINS,
          "https://www.facebook.com",
          "https://connect.facebook.net",
          "https://www.google-analytics.com",
          "https://analytics.google.com",
          "https://www.googletagmanager.com",
          "https://analytics.tiktok.com",
        ],
        frameSrc: [
          "'self'",
          "https://www.google.com",
          "https://maps.google.com",
          "https://www.googletagmanager.com",
        ],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        frameAncestors: ["'self'"],
        ...(IS_PRODUCTION ? {} : { upgradeInsecureRequests: null }),
      },
    },
  }),
);

app.use(cors({ origin: CORS_ORIGINS, credentials: true }));
app.use(cookieParser());
app.use(express.json());
app.use("/api", csrfOriginGuard);

// Public API routes
app.use("/api/products", productRoutes);
app.use("/api/storefront", publicStorefrontRoutes);
app.use("/api/public", publicPlatformRoutes);
app.use("/api/orders", orderRoutes);

// Auth & uploads — shared by all roles
app.use("/api/auth", adminAuthRoutes);
app.use("/api/uploads", uploadRoutes);

// Platform super admin — platform scope
app.use("/api/admin/super", adminSuperRoutes);

// Shop operations — shop scope
app.use("/api/shop/products", adminProductRoutes);
app.use("/api/shop/settings", adminSettingsRoutes);
app.use("/api/shop/courier/locations", adminCourierLocationRoutes);
app.use("/api/shop/orders", adminOrderRoutes);
app.use("/api/shop/coupons", adminCouponRoutes);
app.use("/api/shop/pages", adminPageRoutes);
app.use("/api/shop/landing-pages", adminLandingPageRoutes);
app.use("/api/shop/brands", adminBrandRoutes);
app.use("/api/shop/categories", adminCategoryRoutes);
app.use("/api/shop/sections", adminSectionRoutes);
app.use("/api/shop/variants", adminVariantRoutes);
app.use("/api/shop/dashboard", adminDashboardRoutes);
app.use("/api/shop/customers", adminCustomerRoutes);
app.use("/api/shop/reports", adminReportRoutes);
app.use("/api/shop/sidebar-stats", adminSidebarStatsRoutes);
app.use("/api/shop/recharge", rechargeRoutes);
app.use("/api/shop/users", adminShopUserRoutes);
app.use("/api/shop/news", adminNewsRoutes);
app.use("/api/shop/support", adminSupportRoutes);
app.use("/api/shop/expenses", adminExpenseRoutes);
app.use("/api/shop/ownership", adminOwnershipRoutes);
app.use("/api/shop/automation/ai-studio", adminAiStudioRoutes);
app.use("/api/shop/automation/meta-ads", adminMetaAdsRoutes);
app.use("/api/shop/automation/inbox", adminInboxRoutes);
app.use("/api/shop/automation/oauth", adminAutomationOAuthRoutes);

// External shop API — authenticated per-shop API key (`/s/:shopSlug/api/*`)
app.use("/s/:shopSlug/api", externalShopApiRoutes);

// Local uploads — served before the SPA fallback
app.use(
  "/uploads",
  express.static(path.resolve(process.cwd(), "uploads"), { maxAge: "7d" }),
);

// health check route
app.get("/", (_req, res) => {
  res.send("Backend is running on nodejs");
});
