import { useMemo } from "react"

import { DEFAULT_HOME_CONFIG, type HomeConfig } from "@/data/homeConfig"
import { useCompanyInfo } from "@/hooks/useCompanyInfo"
import { buildWhatsAppUrl } from "@/lib/companyInfo"

/**
 * Homepage configuration with platform company information layered on top.
 * Shared by the landing page and the standalone `/contact` route so branding,
 * contact details and social links stay consistent everywhere.
 */
export function useHomeConfig(): HomeConfig {
  const { data: companyInfo } = useCompanyInfo()

  return useMemo<HomeConfig>(() => {
    const socialUrls: Record<string, string | null> = {
      facebook: companyInfo.facebookUrl,
      x: companyInfo.xUrl,
      linkedin: companyInfo.linkedinUrl,
      instagram: companyInfo.instagramUrl,
      youtube: companyInfo.youtubeUrl,
    }

    return {
      ...DEFAULT_HOME_CONFIG,
      brand: companyInfo.companyName,
      brandTagline: companyInfo.tagline,
      nav: {
        ...DEFAULT_HOME_CONFIG.nav,
        logoUrl: companyInfo.logoUrl || DEFAULT_HOME_CONFIG.nav.logoUrl,
      },
      hero: {
        ...DEFAULT_HOME_CONFIG.hero,
        emblemLabel: companyInfo.companyName,
        emblemCaption: companyInfo.tagline,
      },
      footer: {
        ...DEFAULT_HOME_CONFIG.footer,
        contact: {
          phone: companyInfo.hotline,
          email: companyInfo.supportEmail,
          address: companyInfo.officeAddress,
        },
        whatsapp: {
          ...DEFAULT_HOME_CONFIG.footer.whatsapp,
          href: buildWhatsAppUrl(companyInfo.whatsappNumber),
        },
        socials: DEFAULT_HOME_CONFIG.footer.socials.map((social) => ({
          ...social,
          href: socialUrls[social.id] || "#contact",
        })),
        copyright:
          companyInfo.copyrightText ||
          `© ${new Date().getFullYear()} ${companyInfo.companyName}. All rights reserved.`,
      },
    }
  }, [companyInfo])
}
