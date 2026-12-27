import { Router } from "express";
import {
  createVariantOption,
  deleteVariantOption,
  listProductVariants,
  listVariantOptions,
  updateVariantOption,
} from "../controllers/adminVariant.controller.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { requirePermission } from "../middleware/requirePermission.js";

const router = Router();

router.use(requireAuth);

router.get("/options", requirePermission("products", "read"), listVariantOptions);
router.post(
  "/options",
  requirePermission("products", "create"),
  createVariantOption,
);
router.put(
  "/options/:id",
  requirePermission("products", "update"),
  updateVariantOption,
);
router.delete(
  "/options/:id",
  requirePermission("products", "delete"),
  deleteVariantOption,
);

router.get(
  "/products",
  requirePermission("products", "read"),
  listProductVariants,
);

export default router;
