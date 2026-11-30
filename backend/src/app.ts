import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import path from "node:path";

import { CORS_ORIGINS } from "./config/env.js";
import productRoutes from "./routes/product.routes.js";
import publicStorefrontRoutes from "./routes/publicStorefront.routes.js";
import orderRoutes from "./routes/order.routes.js";
import adminAuthRoutes from "./routes/adminAuth.routes.js";
import adminProductRoutes from "./routes/adminProduct.routes.js";
import adminSettingsRoutes from "./routes/adminSettings.routes.js";
import adminOrderRoutes from "./routes/adminOrder.routes.js";
import adminCourierLocationRoutes from "./routes/adminCourierLocation.routes.js";
import adminCouponRoutes from "./routes/adminCoupon.routes.js";
import adminPageRoutes from "./routes/adminPage.routes.js";
import adminBrandRoutes from "./routes/adminBrand.routes.js";
import adminCategoryRoutes from "./routes/adminCategory.routes.js";
import adminDashboardRoutes from "./routes/adminDashboard.routes.js";
import adminSuperRoutes from "./routes/adminSuper.routes.js";
import adminSidebarStatsRoutes from "./routes/adminSidebarStats.routes.js";
import rechargeRoutes from "./routes/recharge.routes.js";
import uploadRoutes from "./routes/upload.routes.js";
import adminShopUserRoutes from "./routes/adminShopUser.routes.js";
import adminNewsRoutes from "./routes/adminNews.routes.js";
import adminSupportRoutes from "./routes/adminSupport.routes.js";

export const app = express();

app.use(cors({ origin: CORS_ORIGINS, credentials: true }));
app.use(cookieParser());
app.use(express.json());

// Public API routes
app.use("/api/products", productRoutes);
app.use("/api/storefront", publicStorefrontRoutes);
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
app.use("/api/shop/brands", adminBrandRoutes);
app.use("/api/shop/categories", adminCategoryRoutes);
app.use("/api/shop/dashboard", adminDashboardRoutes);
app.use("/api/shop/sidebar-stats", adminSidebarStatsRoutes);
app.use("/api/shop/recharge", rechargeRoutes);
app.use("/api/shop/users", adminShopUserRoutes);
app.use("/api/shop/news", adminNewsRoutes);
app.use("/api/shop/support", adminSupportRoutes);

// Local uploads — served before the SPA fallback
app.use(
  "/uploads",
  express.static(path.resolve(process.cwd(), "uploads"), { maxAge: "7d" }),
);

// Frontend SPA fallback
const frontendDistPath = path.resolve(process.cwd(), "../frontend/dist");
app.use(express.static(frontendDistPath));

app.use((req, res, next) => {
  if (req.path.startsWith("/api")) {
    return next();
  }
  res.sendFile(path.join(frontendDistPath, "index.html"));
});
