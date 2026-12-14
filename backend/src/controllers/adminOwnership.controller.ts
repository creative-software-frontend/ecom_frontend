import type { Request, Response } from "express";

import { logAudit } from "../lib/auditLog.js";
import {
  InvalidOwnershipImageError,
  OWNERSHIP_KEY_RE,
  extractOwnershipKey,
  privateOwnershipFileExists,
  readPrivateOwnershipFile,
  savePrivateOwnershipImage,
} from "../lib/ownershipStorage.js";
import { serializeOwnershipForShop } from "../lib/ownershipDto.js";
import { extractNidDetailsFromBuffers } from "../lib/nidOcr.js";
import { prisma } from "../lib/prisma.js";
import { sendValidationError } from "../lib/validation.js";
import {
  extractNidSchema,
  submitOwnershipSchema,
} from "../schemas/ownership.schema.js";

const LOCKED_MESSAGE =
  "Ownership details are locked while pending review or after verification.";

type OwnershipScope = { shopId: number; userId: number };

function scopeOf(req: Request): OwnershipScope | null {
  const user = req.user;
  if (user === undefined || user.shopId === null) return null;
  return { shopId: user.shopId, userId: user.id };
}

function forbid(res: Response) {
  return res.status(403).json({
    success: false,
    message: "Shop admin access required",
  });
}

function isLocked(status: string | undefined): boolean {
  return status === "pending" || status === "verified";
}

async function currentStatus(shopId: number): Promise<string | undefined> {
  const row = await prisma.shopOwnership.findUnique({
    where: { shopId },
    select: { status: true },
  });
  return row?.status;
}

export async function getOwnership(req: Request, res: Response) {
  const scope = scopeOf(req);
  if (scope === null) return forbid(res);

  try {
    const row = await prisma.shopOwnership.findUnique({
      where: { shopId: scope.shopId },
    });
    return res.json({
      success: true,
      data: serializeOwnershipForShop(row, scope.shopId),
    });
  } catch (error) {
    console.error("getOwnership failed:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function uploadOwnershipDocument(req: Request, res: Response) {
  const scope = scopeOf(req);
  if (scope === null) return forbid(res);

  const buffer = req.file?.buffer;
  if (!buffer) {
    return res.status(422).json({
      success: false,
      message: "Select an image file to upload.",
    });
  }

  try {
    if (isLocked(await currentStatus(scope.shopId))) {
      return res.status(409).json({ success: false, message: LOCKED_MESSAGE });
    }

    const key = await savePrivateOwnershipImage(scope.shopId, buffer);
    void logAudit({
      req,
      action: "ownership.document_upload",
      entityType: "shop_ownership",
      entityId: scope.shopId,
      targetShopId: scope.shopId,
      metadata: { key },
    });

    return res.status(201).json({
      success: true,
      data: { key, url: `/api/shop/ownership/documents/${key}` },
    });
  } catch (error) {
    if (error instanceof InvalidOwnershipImageError) {
      return res.status(422).json({
        success: false,
        message: error.message,
      });
    }
    console.error("uploadOwnershipDocument failed:", error);
    return res
      .status(500)
      .json({ success: false, message: "Could not save the document." });
  }
}

export async function getOwnershipDocument(req: Request, res: Response) {
  const scope = scopeOf(req);
  if (scope === null) return forbid(res);

  const filename = req.params.filename;
  if (typeof filename !== "string" || !OWNERSHIP_KEY_RE.test(filename)) {
    return res.status(404).json({ success: false, message: "Document not found" });
  }

  try {
    const buffer = await readPrivateOwnershipFile(scope.shopId, filename);
    if (buffer === null) {
      return res
        .status(404)
        .json({ success: false, message: "Document not found" });
    }

    res.setHeader("Content-Type", "image/webp");
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    return res.send(buffer);
  } catch (error) {
    console.error("getOwnershipDocument failed:", error);
    return res
      .status(500)
      .json({ success: false, message: "Could not read the document." });
  }
}

export async function extractOwnershipNid(req: Request, res: Response) {
  const scope = scopeOf(req);
  if (scope === null) return forbid(res);

  const parsed = extractNidSchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  try {
    if (isLocked(await currentStatus(scope.shopId))) {
      return res.status(409).json({ success: false, message: LOCKED_MESSAGE });
    }

    const keys = [parsed.data.nidFrontKey, parsed.data.nidBackKey].filter(
      (key): key is string => typeof key === "string",
    );
    const buffers = await Promise.all(
      keys.map((key) => readPrivateOwnershipFile(scope.shopId, key)),
    );
    if (buffers.some((buffer) => buffer === null)) {
      return res.status(422).json({
        success: false,
        message: "Uploaded NID image not found.",
      });
    }

    const details = await extractNidDetailsFromBuffers(
      buffers.filter((buffer): buffer is Buffer => buffer !== null),
    );
    return res.json({ success: true, data: details });
  } catch (error) {
    console.error("extractOwnershipNid failed:", error);
    return res
      .status(500)
      .json({ success: false, message: "Could not extract NID details." });
  }
}

export async function submitOwnership(req: Request, res: Response) {
  const scope = scopeOf(req);
  if (scope === null) return forbid(res);

  const parsed = submitOwnershipSchema.safeParse(req.body);
  if (!parsed.success) return sendValidationError(res, parsed.error);

  try {
    if (isLocked(await currentStatus(scope.shopId))) {
      return res.status(409).json({ success: false, message: LOCKED_MESSAGE });
    }

    const data = parsed.data;
    const profilePhotoKey = extractOwnershipKey(data.profilePhotoKey);
    const nidFrontKey = extractOwnershipKey(data.nidFrontKey);
    const nidBackKey = extractOwnershipKey(data.nidBackKey);
    const keys = [profilePhotoKey, nidFrontKey, nidBackKey];
    const exists = await Promise.all(
      keys.map((key) =>
        key === null
          ? Promise.resolve(false)
          : privateOwnershipFileExists(scope.shopId, key),
      ),
    );
    if (exists.some((present) => !present)) {
      return res.status(422).json({
        success: false,
        message: "Uploaded documents are missing.",
      });
    }

    const fields = {
      status: "pending",
      profilePhotoKey: profilePhotoKey ?? null,
      nidFrontKey: nidFrontKey ?? null,
      nidBackKey: nidBackKey ?? null,
      fullName: data.fullName,
      nidNumber: data.nidNumber,
      dateOfBirth: data.dateOfBirth,
      fatherOrHusbandName: data.fatherOrHusbandName ?? null,
      motherName: data.motherName ?? null,
      address: data.address,
      submittedById: scope.userId,
      submittedAt: new Date(),
      adminNote: null,
      reviewedById: null,
      reviewedAt: null,
    };

    const row = await prisma.shopOwnership.upsert({
      where: { shopId: scope.shopId },
      create: { shopId: scope.shopId, ...fields },
      update: fields,
    });

    void logAudit({
      req,
      action: "ownership.submit",
      entityType: "shop_ownership",
      entityId: row.id,
      targetShopId: scope.shopId,
      metadata: { fullName: row.fullName },
    });

    return res.json({
      success: true,
      data: serializeOwnershipForShop(row, scope.shopId),
    });
  } catch (error) {
    console.error("submitOwnership failed:", error);
    return res
      .status(500)
      .json({ success: false, message: "Could not submit ownership details." });
  }
}
