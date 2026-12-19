import { Router } from "express";
import {
  getPublicStorefront,
  getPublicStorefrontLanding,
  getPublicStorefrontLandingById,
  getPublicStorefrontPage,
  getPublicStorefrontProduct,
} from "../controllers/publicStorefront.controller.js";

const router = Router();

router.get("/:shopSlug", getPublicStorefront);
router.get("/:shopSlug/landing", getPublicStorefrontLanding);
router.get("/:shopSlug/landing/:landingId", getPublicStorefrontLandingById);
router.get("/:shopSlug/products/:productSlug", getPublicStorefrontProduct);
router.get("/:shopSlug/pages/:pageSlug", getPublicStorefrontPage);

export default router;
