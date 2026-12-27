import type { Request, Response } from "express";
import { logAudit } from "../lib/auditLog.js";
import { prisma } from "../lib/prisma.js";
import { sendValidationError } from "../lib/validation.js";
import { platformSettingsSchema } from "../schemas/platformSettings.schema.js";

/* ================================================================
   Platform company information — single database-backed source of
   truth managed by Super Admin under Platform Settings.
   ================================================================ */

export const DEFAULT_PLATFORM_COMPANY_INFO = {
  companyName: "DZKOM",
  tagline: "Smart Order Management",
  logoUrl: null,
  hotline: "01891614300",
  whatsappNumber: "8801891614300",
  supportHours: "9 AM – 10 PM",
  supportEmail: "hello@dzkom.com",
  officeAddress: "Level 5, Gulshan Avenue, Dhaka 1212, Bangladesh",
  facebookUrl: null,
  xUrl: null,
  linkedinUrl: null,
  instagramUrl: null,
  youtubeUrl: null,
  copyrightText: null,
} as const;

export type CompanyInfoDto = {
  companyName: string;
  tagline: string;
  logoUrl: string | null;
  hotline: string;
  whatsappNumber: string;
  supportHours: string;
  supportEmail: string;
  officeAddress: string;
  facebookUrl: string | null;
  xUrl: string | null;
  linkedinUrl: string | null;
  instagramUrl: string | null;
  youtubeUrl: string | null;
  copyrightText: string | null;
};

type PlatformSettingsRow = {
  companyName: string;
  tagline: string;
  logoUrl: string | null;
  hotline: string;
  whatsappNumber: string;
  supportHours: string;
  supportEmail: string;
  officeAddress: string;
  facebookUrl: string | null;
  xUrl: string | null;
  linkedinUrl: string | null;
  instagramUrl: string | null;
  youtubeUrl: string | null;
  copyrightText: string | null;
};

function toCompanyInfoDto(row: PlatformSettingsRow | null): CompanyInfoDto {
  if (!row) return { ...DEFAULT_PLATFORM_COMPANY_INFO };
  return {
    companyName: row.companyName,
    tagline: row.tagline,
    logoUrl: row.logoUrl,
    hotline: row.hotline,
    whatsappNumber: row.whatsappNumber,
    supportHours: row.supportHours,
    supportEmail: row.supportEmail,
    officeAddress: row.officeAddress,
    facebookUrl: row.facebookUrl,
    xUrl: row.xUrl,
    linkedinUrl: row.linkedinUrl,
    instagramUrl: row.instagramUrl,
    youtubeUrl: row.youtubeUrl,
    copyrightText: row.copyrightText,
  };
}

async function readPlatformSettings() {
  return prisma.platformSettings.findUnique({ where: { id: 1 } });
}

/** Public read-only company profile — safe fields only, never 404. */
export async function getPublicCompanyInfo(_req: Request, res: Response) {
  try {
    const row = await readPlatformSettings();
    res.set("Cache-Control", "no-store");
    return res.json({ success: true, data: toCompanyInfoDto(row) });
  } catch (error) {
    console.error("getPublicCompanyInfo failed:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

/** Current values for the Super Admin Platform Settings form. */
export async function getSuperCompanyInfo(_req: Request, res: Response) {
  try {
    const row = await readPlatformSettings();
    return res.json({ success: true, data: toCompanyInfoDto(row) });
  } catch (error) {
    console.error("getSuperCompanyInfo failed:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

/** Upsert the singleton and record an audit entry. */
export async function updateSuperCompanyInfo(req: Request, res: Response) {
  const parsed = platformSettingsSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendValidationError(res, parsed.error, { emptyPathKey: "form" });
  }

  const values = parsed.data;

  try {
    const row = await prisma.platformSettings.upsert({
      where: { id: 1 },
      create: { id: 1, ...values },
      update: values,
    });

    void logAudit({
      req,
      action: "platform.company_info.update",
      entityType: "platform_settings",
      entityId: 1,
      metadata: { companyName: row.companyName },
    });

    return res.json({ success: true, data: toCompanyInfoDto(row) });
  } catch (error) {
    console.error("updateSuperCompanyInfo failed:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}
