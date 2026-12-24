import { Router } from "express";
import {
  createAiLibraryItem,
  deleteAiLibraryItem,
  dismissAiIdea,
  generateAiContent,
  getAiAdDoctor,
  getAiStudioSettings,
  listAiIdeas,
  listAiLibrary,
  listAiStudioProducts,
  restoreAiIdeas,
  updateAiStudioSettings,
} from "../controllers/adminAiStudio.controller.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { requirePermission } from "../middleware/requirePermission.js";

const router = Router();

router.use(requireAuth);

router.get("/products", requirePermission("marketing", "read"), listAiStudioProducts);
router.get("/ideas", requirePermission("marketing", "read"), listAiIdeas);
router.post("/ideas/dismiss", requirePermission("marketing", "update"), dismissAiIdea);
router.delete("/ideas/dismiss", requirePermission("marketing", "update"), restoreAiIdeas);
router.post("/generate", requirePermission("marketing", "update"), generateAiContent);
router.get("/library", requirePermission("marketing", "read"), listAiLibrary);
router.post("/library", requirePermission("marketing", "create"), createAiLibraryItem);
router.delete("/library/:id", requirePermission("marketing", "delete"), deleteAiLibraryItem);
router.get("/settings", requirePermission("marketing", "read"), getAiStudioSettings);
router.put("/settings", requirePermission("marketing", "update"), updateAiStudioSettings);
router.get("/ad-doctor", requirePermission("marketing", "read"), getAiAdDoctor);

export default router;
