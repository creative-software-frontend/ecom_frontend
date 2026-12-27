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
// :landingId accepts a numeric landing page id or a URL slug.
router.get("/:shopSlug/landing/:landingId", getPublicStorefrontLandingById);
router.get("/:shopSlug/products/:productSlug", getPublicStorefrontProduct);
router.get("/:shopSlug/pages/:pageSlug", getPublicStorefrontPage);

export default router;
