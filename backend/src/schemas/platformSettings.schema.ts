import { z } from "zod";

/**
 * Platform company information schema.
 *
 * The API accepts an empty string for optional URLs and email, which is
 * normalised to `null` before it reaches the database. URL checks are
 * deliberately strict enough to reject `javascript:` (and other non-http
 * schemes) so the values can be rendered in the public site safely.
 */

const trimmed = (min: number, max: number, message: string) =>
  z
    .string()
    .trim()
    .min(min, message)
    .max(max, `Must be ${max} characters or fewer`);

const optionalUrl = (message: string) =>
  z.preprocess(
    (value) => (typeof value === "string" && value.trim() === "" ? null : value),
    z
      .string()
      .trim()
      .max(500, "Must be 500 characters or fewer")
      .refine((value) => /^https?:\/\/\S+$/i.test(value), message)
      .nullable(),
  );

const optionalLogoUrl = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? null : value),
  z
    .string()
    .trim()
    .max(500, "Must be 500 characters or fewer")
    .refine(
      (value) =>
        value.startsWith("/uploads/") || /^https?:\/\/\S+$/i.test(value),
      "Logo must be an uploaded image path (/uploads/...) or an http(s) URL",
    )
    .nullable(),
);

const optionalCopyright = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? null : value),
  z
    .string()
    .trim()
    .max(200, "Must be 200 characters or fewer")
    .nullable(),
);

export const platformSettingsSchema = z.object({
  companyName: trimmed(1, 120, "Company name is required"),
  tagline: trimmed(1, 200, "Tagline is required"),
  logoUrl: optionalLogoUrl,
  hotline: trimmed(1, 40, "Hotline is required"),
  whatsappNumber: trimmed(1, 40, "WhatsApp number is required"),
  supportHours: trimmed(1, 80, "Support hours are required"),
  supportEmail: z
    .string()
    .trim()
    .min(1, "Support email is required")
    .max(160, "Must be 160 characters or fewer")
    .email("Enter a valid email address"),
  officeAddress: trimmed(1, 300, "Office address is required"),
  facebookUrl: optionalUrl("Enter a valid URL starting with http:// or https://"),
  xUrl: optionalUrl("Enter a valid URL starting with http:// or https://"),
  linkedinUrl: optionalUrl("Enter a valid URL starting with http:// or https://"),
  instagramUrl: optionalUrl("Enter a valid URL starting with http:// or https://"),
  youtubeUrl: optionalUrl("Enter a valid URL starting with http:// or https://"),
  copyrightText: optionalCopyright,
});

export type PlatformSettingsInput = z.infer<typeof platformSettingsSchema>;
