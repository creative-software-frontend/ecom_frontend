import { Router } from "express";
import {
  createSection,
  deleteSection,
  listSections,
  updateSection,
} from "../controllers/adminSection.controller.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { requirePermission } from "../middleware/requirePermission.js";

const router = Router();

router.use(requireAuth);

router.get("/", requirePermission("products", "read"), listSections);
router.post("/", requirePermission("products", "create"), createSection);
router.put("/:id", requirePermission("products", "update"), updateSection);
router.delete("/:id", requirePermission("products", "delete"), deleteSection);

export default router;
