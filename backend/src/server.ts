import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import dotenv from "dotenv";
import { app } from "./app.js";

import { CORS_ORIGINS } from "./config/env.js";
import productRoutes from "./routes/product.routes.js";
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
import path from "node:path";

dotenv.config();

const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors({ origin: CORS_ORIGINS, credentials: true }));
app.use(cookieParser());
app.use(express.json());

// API Routes
app.use("/api/products", productRoutes);
app.use("/api/orders", orderRoutes);
// Auth — shared by all roles (super admin + shop users)
app.use("/api/auth", adminAuthRoutes);
app.use("/api/uploads", uploadRoutes);

// Platform super admin — platform scope
app.use("/api/admin/super", adminSuperRoutes);
// Shop operations — shop admin scope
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
// // Health check route
// app.get("/", (req, res) => {
//   res.status(200).json({
//     success: true,
//     message: "Server is running successfully.",
//   });
// });

// Local uploads — served before the SPA fallback so image URLs resolve.
app.use(
  "/uploads",
  express.static(path.resolve(process.cwd(), "uploads"), { maxAge: "7d" }),
);

// ফ্রন্টএন্ডের dist ফোল্ডার স্ট্যাটিক হিসেবে সার্ভ করা
const frontendDistPath = path.resolve(process.cwd(), "../frontend/dist");
app.use(express.static(frontendDistPath));

// SPA ফলব্যাক মিডলওয়্যার
app.use((req, res, next) => {
  if (req.path.startsWith("/api")) {
    return next();
  }
  res.sendFile(path.join(frontendDistPath, "index.html"));
});

app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});
