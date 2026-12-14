import { Router } from "express";

import {
  extractOwnershipNid,
  getOwnership,
  getOwnershipDocument,
  submitOwnership,
  uploadOwnershipDocument,
} from "../controllers/adminOwnership.controller.js";
import { requireAuth } from "../middleware/requireAuth.js";
import { requireShopAdminOnly } from "../middleware/requireShopAdminOnly.js";
import { uploadImageMiddleware } from "../middleware/uploadImage.js";

const router = Router();

// Every shop ownership endpoint requires a shop admin of the current shop.
router.use(requireAuth);
router.use(requireShopAdminOnly);

router.get("/", getOwnership);
router.post("/documents", uploadImageMiddleware, uploadOwnershipDocument);
router.get("/documents/:filename", getOwnershipDocument);
router.post("/extract-nid", extractOwnershipNid);
router.post("/submit", submitOwnership);

export default router;
