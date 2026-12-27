import type { Request, Response } from "express";
import {
  getCountries,
  getCountryCallingCode,
  parsePhoneNumberFromString,
  type CountryCode,
} from "libphonenumber-js";
import type { Prisma } from "../../generated/prisma/client.js";
import { logAudit } from "../lib/auditLog.js";
import { parseId } from "../lib/parseId.js";
import { prisma } from "../lib/prisma.js";
import { sendRateLimitError } from "../lib/rateLimit.js";
import { sendValidationError } from "../lib/validation.js";
import {
  DEFAULT_COUNTRY_NAME,
  createDemoRequestSchema,
  demoRequestListQuerySchema,
  updateDemoRequestSchema,
} from "../schemas/demoRequest.schema.js";

/** Anonymous submissions may not repeat the same email inside this window. */
const DEMO_REQUEST_COOLDOWN_MS = 60 * 60 * 1000;

/** A national number is stored without its calling code or leading zero. */
const MIN_NATIONAL_DIGITS = 6;
const MAX_NATIONAL_DIGITS = 15;

const REGION_NAMES = new Intl.DisplayNames(["en"], { type: "region" });
const SUPPORTED_COUNTRIES = new Set<string>(getCountries());

function digitsOnly(value: string): string {
  return value.replace(/\D/g, "");
}

/** Resolves the first ISO country assigned to a dialling code (e.g. +880 → BD). */
function findCountryIsoByDialCode(dialCode: string): CountryCode | undefined {
  const target = digitsOnly(dialCode);
  if (!target) return undefined;

  for (const iso of getCountries()) {
    if (getCountryCallingCode(iso) === target) return iso;
  }
  return undefined;
}

function resolveCountryIso(
  dialCode: string,
  iso: string | null | undefined,
): CountryCode | undefined {
  if (iso) {
    const candidate = iso.toUpperCase();
    if (SUPPORTED_COUNTRIES.has(candidate)) return candidate as CountryCode;
  }
  return findCountryIsoByDialCode(dialCode);
}

function resolveCountryName(
  iso: CountryCode | undefined,
  providedName: string | null | undefined,
): string {
  if (iso) {
    try {
      const name = REGION_NAMES.of(iso);
      if (name) return name;
    } catch {
      // Invalid region codes fall through to the provided value.
    }
  }

  const trimmed = providedName?.trim();
  return trimmed ? trimmed : DEFAULT_COUNTRY_NAME;
}

type NormalizedPhone = {
  /** National digits only: no `+`, no calling code, no leading zero. */
  national: string;
  /** Dialling code including the `+`, e.g. `+880`. */
  dialCode: string;
  iso: CountryCode | undefined;
};

/**
 * Splits a raw phone number into its national digits. Handles national input
 * (`017…`), full international input (`88017…`, `+880017…`) and numbers pasted
 * with a different calling code (`+91 0987…`).
 */
function normalizePhone(
  rawNumber: string,
  fallbackIso: CountryCode | undefined,
  fallbackDialCode: string,
): NormalizedPhone {
  const trimmed = rawNumber.trim();
  const parsed = parsePhoneNumberFromString(trimmed, fallbackIso);

  if (parsed) {
    return {
      national: parsed.nationalNumber.replace(/^0+/, ""),
      dialCode: `+${parsed.countryCallingCode}`,
      iso: parsed.country,
    };
  }

  // Fallback for values libphonenumber cannot parse: drop an international
  // prefix, the selected calling code and any national leading zero.
  let digits = digitsOnly(trimmed);
  const hadInternationalPrefix = /^(\+|00)/.test(trimmed);
  if (hadInternationalPrefix && digits.startsWith("00")) digits = digits.slice(2);

  const fallbackDialDigits = digitsOnly(fallbackDialCode);
  if (
    fallbackDialDigits &&
    digits.startsWith(fallbackDialDigits) &&
    digits.length > fallbackDialDigits.length
  ) {
    digits = digits.slice(fallbackDialDigits.length);
  }

  return {
    national: digits.replace(/^0+/, ""),
    dialCode: fallbackDialCode,
    iso: fallbackIso,
  };
}

function isNationalLengthValid(national: string): boolean {
  return (
    national.length >= MIN_NATIONAL_DIGITS &&
    national.length <= MAX_NATIONAL_DIGITS
  );
}

type DemoRequestWithReviewer = Prisma.DemoRequestGetPayload<{
  include: {
    reviewedBy: { select: { id: true; name: true; email: true } };
  };
}>;

function serializeDemoRequest(row: DemoRequestWithReviewer) {
  return {
    id: row.id,
    fullName: row.fullName,
    email: row.email,
    phone: row.phone,
    countryCode: row.countryCode,
    countryName: row.countryName,
    whatsapp: row.whatsapp,
    company: row.company,
    companySize: row.companySize,
    service: row.service,
    message: row.message,
    status: row.status,
    adminNote: row.adminNote,
    ipAddress: row.ipAddress,
    reviewedAt: row.reviewedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    reviewedBy: row.reviewedBy,
  };
}

function notFound(res: Response) {
  return res
    .status(404)
    .json({ success: false, message: "Demo request not found." });
}

/** Public homepage form submission. */
export async function submitDemoRequest(req: Request, res: Response) {
  const body: unknown = req.body;

  // Honeypot — bots fill every field. Reject silently before validation so a
  // filled value never reaches the database.
  if (
    typeof body === "object" &&
    body !== null &&
    typeof (body as Record<string, unknown>).website === "string" &&
    ((body as Record<string, unknown>).website as string).trim() !== ""
  ) {
    return res.status(422).json({
      success: false,
      message: "Request could not be submitted.",
    });
  }

  const parsed = createDemoRequestSchema.safeParse(body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  const { fullName, email, phone, company, companySize, service } = parsed.data;
  const message = parsed.data.message ?? null;

  const providedDialCode = parsed.data.countryCode;
  const providedIso = resolveCountryIso(
    providedDialCode,
    parsed.data.countryIso,
  );

  const phoneNormalized = normalizePhone(phone, providedIso, providedDialCode);
  const phoneWasInternational = /^(\+|00)/.test(phone.trim());

  // When the user pasted a full international number, trust its calling code
  // instead of the country that happened to be selected in the dropdown.
  const countryCode = phoneWasInternational
    ? phoneNormalized.dialCode
    : providedDialCode;
  const countryIso = phoneWasInternational
    ? (phoneNormalized.iso ?? providedIso)
    : providedIso;
  const countryName = resolveCountryName(
    countryIso,
    parsed.data.countryName,
  );

  const whatsappNational = parsed.data.whatsapp
    ? normalizePhone(parsed.data.whatsapp, countryIso, countryCode).national
    : null;

  const fieldErrors: Record<string, string> = {};
  if (!isNationalLengthValid(phoneNormalized.national)) {
    fieldErrors.phone = "Enter a valid phone number with 6 to 15 digits.";
  }
  if (whatsappNational !== null && !isNationalLengthValid(whatsappNational)) {
    fieldErrors.whatsapp =
      "Enter a valid WhatsApp number with 6 to 15 digits.";
  }
  if (Object.keys(fieldErrors).length > 0) {
    return res.status(422).json({
      success: false,
      message: "Validation failed",
      errors: fieldErrors,
    });
  }

  try {
    const recent = await prisma.demoRequest.findFirst({
      where: {
        email,
        status: "new",
        createdAt: { gte: new Date(Date.now() - DEMO_REQUEST_COOLDOWN_MS) },
      },
      select: { createdAt: true },
    });

    if (recent) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil(
          (recent.createdAt.getTime() +
            DEMO_REQUEST_COOLDOWN_MS -
            Date.now()) /
            1000,
        ),
      );
      return sendRateLimitError(
        res,
        "A demo request with this email was submitted recently. Please try again later.",
        retryAfterSeconds,
      );
    }

    const created = await prisma.demoRequest.create({
      data: {
        fullName,
        email,
        phone: phoneNormalized.national,
        countryCode,
        countryName,
        whatsapp: whatsappNational,
        company,
        companySize: companySize ?? null,
        service: service ?? null,
        message,
        status: "new",
        ipAddress: req.ip ? req.ip.slice(0, 64) : null,
      },
      select: { id: true, status: true },
    });

    return res.status(201).json({ success: true, data: created });
  } catch (error) {
    console.error("submitDemoRequest failed:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

/** Super Admin list with pagination, status filter, search and summary cards. */
export async function listSuperDemoRequests(req: Request, res: Response) {
  const parsed = demoRequestListQuerySchema.safeParse(req.query);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  const { status, q, page, limit } = parsed.data;
  const where: Prisma.DemoRequestWhereInput = {
    ...(status !== "all" && { status }),
    ...(q && {
      OR: [
        { fullName: { contains: q } },
        { email: { contains: q } },
        { phone: { contains: q } },
        { whatsapp: { contains: q } },
        { company: { contains: q } },
        { countryName: { contains: q } },
      ],
    }),
  };

  try {
    const [items, total, groups] = await Promise.all([
      prisma.demoRequest.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        include: {
          reviewedBy: { select: { id: true, name: true, email: true } },
        },
      }),
      prisma.demoRequest.count({ where }),
      prisma.demoRequest.groupBy({
        by: ["status"],
        _count: { _all: true },
      }),
    ]);

    let newCount = 0;
    let contactedCount = 0;
    let scheduledCount = 0;
    let closedCount = 0;
    let spamCount = 0;

    for (const row of groups) {
      const count = row._count?._all ?? 0;
      switch (row.status) {
        case "new":
          newCount = count;
          break;
        case "contacted":
          contactedCount = count;
          break;
        case "scheduled":
          scheduledCount = count;
          break;
        case "closed":
          closedCount = count;
          break;
        case "spam":
          spamCount = count;
          break;
        default:
          break;
      }
    }

    return res.json({
      success: true,
      data: {
        items: items.map((item) => serializeDemoRequest(item)),
        page,
        limit,
        total,
        summary: {
          newCount,
          contactedCount,
          scheduledCount,
          closedCount,
          spamCount,
          total:
            newCount +
            contactedCount +
            scheduledCount +
            closedCount +
            spamCount,
        },
      },
    });
  } catch (error) {
    console.error("listSuperDemoRequests failed:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

/** Super Admin update: triage status and internal note. */
export async function updateSuperDemoRequest(req: Request, res: Response) {
  const id = parseId(req.params.id);
  if (id === null) return notFound(res);

  const parsed = updateDemoRequestSchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  try {
    const existing = await prisma.demoRequest.findUnique({
      where: { id },
      select: { id: true, status: true, company: true },
    });
    if (!existing) return notFound(res);

    const updated = await prisma.demoRequest.update({
      where: { id },
      data: {
        ...(parsed.data.status !== undefined && {
          status: parsed.data.status,
        }),
        ...(parsed.data.adminNote !== undefined && {
          adminNote: parsed.data.adminNote,
        }),
        reviewedById: req.user!.id,
        reviewedAt: new Date(),
      },
      include: {
        reviewedBy: { select: { id: true, name: true, email: true } },
      },
    });

    void logAudit({
      req,
      action: "demo_request.update",
      entityType: "demo_request",
      entityId: id,
      metadata: {
        leadId: id,
        status: updated.status,
        previousStatus: existing.status,
        company: existing.company,
      },
    });

    return res.json({
      success: true,
      data: serializeDemoRequest(updated),
    });
  } catch (error) {
    console.error("updateSuperDemoRequest failed:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

/** Super Admin delete — permanently removes the lead row. */
export async function deleteSuperDemoRequest(req: Request, res: Response) {
  const id = parseId(req.params.id);
  if (id === null) return notFound(res);

  try {
    const existing = await prisma.demoRequest.findUnique({
      where: { id },
      select: { id: true, status: true, company: true },
    });
    if (!existing) return notFound(res);

    await prisma.demoRequest.delete({ where: { id } });

    void logAudit({
      req,
      action: "demo_request.delete",
      entityType: "demo_request",
      entityId: id,
      metadata: {
        leadId: id,
        status: existing.status,
        company: existing.company,
      },
    });

    return res.json({ success: true, data: { id } });
  } catch (error) {
    console.error("deleteSuperDemoRequest failed:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}
