import type { Request, Response } from "express";
import type { Prisma } from "../../generated/prisma/client.js";
import { logAudit } from "../lib/auditLog.js";
import { parseId } from "../lib/parseId.js";
import { prisma } from "../lib/prisma.js";
import { sendRateLimitError } from "../lib/rateLimit.js";
import { sendValidationError } from "../lib/validation.js";
import {
  createDemoRequestSchema,
  demoRequestListQuerySchema,
  updateDemoRequestSchema,
} from "../schemas/demoRequest.schema.js";

/** Anonymous submissions may not repeat the same email inside this window. */
const DEMO_REQUEST_COOLDOWN_MS = 60 * 60 * 1000;

const DEFAULT_COUNTRY_CODE = "+880";
const DEFAULT_COUNTRY_NAME = "Bangladesh";

function digitsOnly(value: string): string {
  return value.replace(/\D/g, "");
}

/**
 * Stores the national part of a phone number. A leading zero is stripped for
 * international formatting, and a duplicated dialling code is removed when the
 * user pasted a full `+country` number.
 */
function normalizeNationalNumber(
  rawNumber: string,
  countryCode: string,
): string {
  const trimmed = rawNumber.trim();
  const hadInternationalPrefix = /^(\+|00)/.test(trimmed);
  let digits = digitsOnly(trimmed);

  if (hadInternationalPrefix) {
    if (digits.startsWith("00")) digits = digits.slice(2);

    const dialDigits = digitsOnly(countryCode);
    if (
      dialDigits &&
      digits.startsWith(dialDigits) &&
      digits.length > dialDigits.length
    ) {
      digits = digits.slice(dialDigits.length);
    }
  }

  return digits.replace(/^0+/, "");
}

type DemoRequestWithReviewer = Prisma.DemoRequestGetPayload<{
  include: {
    reviewedBy: { select: { id: true; name: true; email: true } };
  };
}>;

function serializeDemoRequest(row: DemoRequestWithReviewer) {
  return {
    id: row.id,
    firstName: row.firstName,
    lastName: row.lastName,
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

  const {
    fullName: providedFullName,
    firstName: providedFirstName,
    lastName: providedLastName,
    email,
    phone,
    company,
    companySize,
    service,
  } = parsed.data;
  const message = parsed.data.message ?? null;

  const countryCode = parsed.data.countryCode?.trim() || DEFAULT_COUNTRY_CODE;
  const countryName = parsed.data.countryName?.trim() || DEFAULT_COUNTRY_NAME;

  // Backward-compatible name resolution: new clients send `fullName`, older
  // clients still send `firstName`/`lastName`.
  const fullName =
    providedFullName?.trim() ||
    [providedFirstName, providedLastName]
      .filter((part): part is string => Boolean(part?.trim()))
      .join(" ")
      .trim();
  const baseFirstName =
    providedFullName?.trim() || providedFirstName?.trim() || fullName;
  const firstName = baseFirstName.slice(0, 80);
  const lastName = providedLastName?.trim() || null;

  const phoneNational = normalizeNationalNumber(phone, countryCode);
  const whatsappNational = parsed.data.whatsapp
    ? normalizeNationalNumber(parsed.data.whatsapp, countryCode)
    : null;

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
        firstName,
        lastName,
        fullName,
        email,
        phone: phoneNational,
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
        { firstName: { contains: q } },
        { lastName: { contains: q } },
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
