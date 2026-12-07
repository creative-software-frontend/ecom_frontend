import { Router } from "express";
import { getPublicCompanyInfo } from "../controllers/platformSettings.controller.js";

const router = Router();

router.get("/company-info", getPublicCompanyInfo);

export default router;
