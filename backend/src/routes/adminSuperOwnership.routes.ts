import { Router } from "express";

import {
  approveSuperOwnership,
  getSuperOwnership,
  getSuperOwnershipDocument,
  listSuperOwnerships,
  rejectSuperOwnership,
} from "../controllers/adminSuperOwnership.controller.js";

const router = Router();

router.get("/", listSuperOwnerships);
router.get("/:shopId", getSuperOwnership);
router.get("/:shopId/documents/:filename", getSuperOwnershipDocument);
router.post("/:shopId/approve", approveSuperOwnership);
router.post("/:shopId/reject", rejectSuperOwnership);

export default router;
