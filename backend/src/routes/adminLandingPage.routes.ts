import { Router } from "express";
import {
  createLandingPage,
  deleteLandingPage,
  getLandingPageById,
  listLandingPages,
  setPrimaryLandingPage,
  updateLandingPage,
  updateLandingPageStatus,
} from "../controllers/adminLandingPage.controller.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { requirePermission } from "../middleware/requirePermission.js";

const router = Router();

router.use(requireAuth);

router.get("/", requirePermission("pages", "read"), listLandingPages);
router.get("/:id", requirePermission("pages", "read"), getLandingPageById);
router.post("/", requirePermission("pages", "create"), createLandingPage);
router.put("/:id", requirePermission("pages", "update"), updateLandingPage);
router.patch(
  "/:id/status",
  requirePermission("pages", "update"),
  updateLandingPageStatus,
);
router.patch(
  "/:id/primary",
  requirePermission("pages", "update"),
  setPrimaryLandingPage,
);
router.delete("/:id", requirePermission("pages", "delete"), deleteLandingPage);

export default router;
