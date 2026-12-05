import { Router } from "express";
import {
  getPublicStorefront,
  getPublicStorefrontPage,
  getPublicStorefrontProduct,
} from "../controllers/publicStorefront.controller.js";

const router = Router();

router.get("/:shopId", getPublicStorefront);
router.get("/:shopId/products/:productSlug", getPublicStorefrontProduct);
router.get("/:shopId/pages/:pageSlug", getPublicStorefrontPage);

export default router;
