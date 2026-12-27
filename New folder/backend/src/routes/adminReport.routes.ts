import { Router } from "express";
import {
  getReportSummary,
  getSalesTrend,
  getTopProducts,
} from "../controllers/adminReport.controller.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { requirePermission } from "../middleware/requirePermission.js";

const router = Router();

router.use(requireAuth);
router.use(requirePermission("orders", "read"));

router.get("/summary", getReportSummary);
router.get("/sales-trend", getSalesTrend);
router.get("/top-products", getTopProducts);

export default router;
