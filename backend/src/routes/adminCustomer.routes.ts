import { Router } from "express";
import {
  getShopCustomerDetails,
  listShopCustomers,
} from "../controllers/adminCustomer.controller.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { requirePermission } from "../middleware/requirePermission.js";

const router = Router();

router.use(requireAuth);
router.use(requirePermission("orders", "read"));

router.get("/", listShopCustomers);
router.get("/details", getShopCustomerDetails);

export default router;
