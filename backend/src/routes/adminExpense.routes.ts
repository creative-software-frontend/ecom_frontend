import { Router } from "express";
import { requireAuth } from "../middleware/requireAuth.js";
import { requirePermission } from "../middleware/requirePermission.js";
import {
  createExpenseHead,
  createExpenseVoucher,
  deleteExpenseHead,
  deleteExpenseVoucher,
  listExpenseHeads,
  listExpenseVouchers,
  updateExpenseHead,
  updateExpenseVoucher,
} from "../controllers/adminExpense.controller.js";

const router = Router();

router.use(requireAuth);

router.get("/heads", requirePermission("expenses", "read"), listExpenseHeads);
router.post("/heads", requirePermission("expenses", "create"), createExpenseHead);
router.put("/heads/:id", requirePermission("expenses", "update"), updateExpenseHead);
router.delete("/heads/:id", requirePermission("expenses", "delete"), deleteExpenseHead);

router.get("/vouchers", requirePermission("expenses", "read"), listExpenseVouchers);
router.post("/vouchers", requirePermission("expenses", "create"), createExpenseVoucher);
router.put("/vouchers/:id", requirePermission("expenses", "update"), updateExpenseVoucher);
router.delete("/vouchers/:id", requirePermission("expenses", "delete"), deleteExpenseVoucher);

export default router;
