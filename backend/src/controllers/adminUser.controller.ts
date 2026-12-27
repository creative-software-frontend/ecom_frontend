import type { Request, Response } from "express";
import { sendValidationError } from "../lib/validation.js";
import bcrypt from "bcryptjs";
import { Prisma } from "../../generated/prisma/client.js";
import { parseId } from "../lib/parseId.js";
import { prisma } from "../lib/prisma.js";
import { logAudit } from "../lib/auditLog.js";
import {
  createUserSchema,
  updateUserSchema,
  resetUserPasswordSchema,
} from "../schemas/adminUser.schema.js";

type UserWithRelations = Prisma.UserGetPayload<{
  include: { role: true; shop: true };
}>;

function getUniqueUserField(error: unknown): "email" | "mobile" | undefined {
  if (
    !(error instanceof Prisma.PrismaClientKnownRequestError) ||
    error.code !== "P2002"
  ) {
    return undefined;
  }

  const target = error.meta?.target;
  const fields = Array.isArray(target)
    ? target.map(String)
    : typeof target === "string"
      ? [target]
      : [];
  if (fields.some((field) => field.includes("email"))) return "email";
  if (fields.some((field) => field.includes("mobile"))) return "mobile";
  return undefined;
}

// Sentinel returned from inside prisma.$transaction instead of throwing a
// business error — the controller translates it into the HTTP response.
function validationResult(
  status: number,
  message: string,
  errors: Record<string, string>
) {
  return {
    ok: false as const,
    status,
    body: { success: false as const, message, errors },
  };
}

function toApiShape(u: UserWithRelations) {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    mobile: u.mobile ?? "",
    roleId: u.roleId,
    role: u.role.name,
    roleDisplayName: u.role.displayName,
    shopId: u.shopId,
    shop: u.shop
      ? { id: u.shop.id, name: u.shop.name, slug: u.shop.slug }
      : null,
    status: u.status,
    lastLoginAt: u.lastLoginAt,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
  };
}

// Count active super_admin users — used to protect the last one.
async function countActiveSuperAdmins(excludeUserId?: number): Promise<number> {
  return prisma.user.count({
    where: {
      status: "active",
      role: { name: "super_admin" },
      ...(excludeUserId && { id: { not: excludeUserId } }),
    },
  });
}

export async function listUsers(req: Request, res: Response) {
  const page = Math.max(1, parseInt(String(req.query.page ?? "1"), 10) || 1);
  const limit = Math.min(
    100,
    Math.max(1, parseInt(String(req.query.limit ?? "50"), 10) || 50),
  );
  const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
  const roleIdInput =
    typeof req.query.roleId === "string" ? req.query.roleId : undefined;
  const shopFilter = req.query.shopId;
  const status =
    typeof req.query.status === "string" ? req.query.status : undefined;

  const where: Prisma.UserWhereInput = {};
  if (q) {
    where.OR = [
      { email: { contains: q } },
      { name: { contains: q } },
      { mobile: { contains: q } },
    ];
  }
  if (roleIdInput) {
    const roleId = parseId(roleIdInput);
    if (roleId === null) {
      return res.status(422).json({
        success: false,
        message: "Invalid role ID",
      });
    }
    where.roleId = roleId;
  }
  if (status) where.status = status;
  // Special value "null" filters platform users (no shop).
  if (shopFilter === "null") where.shopId = null;
  else if (typeof shopFilter === "string") {
    const shopId = parseId(shopFilter);
    if (shopId === null) {
      return res.status(422).json({
        success: false,
        message: "Invalid shop ID",
      });
    }
    where.shopId = shopId;
  }

  try {
    const [items, total] = await Promise.all([
      prisma.user.findMany({
        where,
        include: { role: true, shop: true },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.user.count({ where }),
    ]);
    return res.json({
      success: true,
      data: { items: items.map(toApiShape), page, limit, total },
    });
  } catch (error) {
    console.error("listUsers failed:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function createUser(req: Request, res: Response) {
  const parsed = createUserSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendValidationError(res, parsed.error);
  }
  const data = parsed.data;

  try {
    const passwordHash = await bcrypt.hash(data.password, 12);

    const result = await prisma.$transaction(async (tx) => {
      const role = await tx.role.findUnique({ where: { id: data.roleId } });
      if (!role) {
        return validationResult(422, "Validation failed", {
          roleId: "Role not found",
        });
      }

      // Shop-scoped roles must have a shop; platform roles must not.
      if (role.scope === "shop" && !data.shopId) {
        return validationResult(422, "Validation failed", {
          shopId: "Shop is required for shop-scoped roles",
        });
      }
      if (role.scope === "platform" && data.shopId) {
        return validationResult(422, "Validation failed", {
          shopId: "Platform roles cannot be assigned to a shop",
        });
      }

      if (data.shopId) {
        const shop = await tx.shop.findUnique({
          where: { id: data.shopId },
          select: { id: true },
        });
        if (!shop) {
          return validationResult(422, "Validation failed", {
            shopId: "Shop not found",
          });
        }
      }

      if (data.status === "active" && role.name === "super_admin") {
        const activeSuperAdmins = await tx.user.count({
          where: { status: "active", role: { name: "super_admin" } },
        });
        if (activeSuperAdmins > 0) {
          return validationResult(
            409,
            "Only one active super admin is allowed.",
            { roleId: "Only one active super admin is allowed." }
          );
        }
      }

      if (
        data.status === "active" &&
        role.name === "shop_admin" &&
        data.shopId
      ) {
        const activeShopAdmins = await tx.user.count({
          where: {
            status: "active",
            role: { name: "shop_admin" },
            shopId: data.shopId,
          },
        });
        if (activeShopAdmins > 0) {
          return validationResult(
            409,
            "This shop already has an active shop admin.",
            { roleId: "This shop already has an active shop admin." }
          );
        }
      }

      const user = await tx.user.create({
        data: {
          email: data.email,
          name: data.name,
          mobile: data.mobile || null,
          passwordHash,
          roleId: data.roleId,
          shopId: data.shopId,
          status: data.status,
        },
        include: { role: true, shop: true },
      });

      return { ok: true as const, user, roleName: role.name };
    });

    if (!result.ok) {
      return res.status(result.status).json(result.body);
    }

    void logAudit({
      req,
      action: "user.create",
      entityType: "user",
      entityId: result.user.id,
      metadata: {
        email: result.user.email,
        role: result.roleName,
        shopId: result.user.shopId,
      },
      targetShopId: result.user.shopId,
    });

    return res.status(201).json({ success: true, data: toApiShape(result.user) });
  } catch (error) {
    const uniqueField = getUniqueUserField(error);
    if (uniqueField) {
      const message =
        uniqueField === "email"
          ? "This email is already registered"
          : "This mobile number is already registered";
      return res.status(409).json({
        success: false,
        message,
        errors: { [uniqueField]: message },
      });
    }
    console.error("createUser failed:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function updateUser(req: Request, res: Response) {
  const id = parseId(req.params.id);
  const actor = req.user!;
  const parsed = updateUserSchema.safeParse(req.body);
  if (!parsed.success) {
    return sendValidationError(res, parsed.error);
  }
  const data = parsed.data;

  if (id === null) {
    return res.status(400).json({
      success: false,
      message: "Invalid user ID",
    });
  }

  try {
    const existing = await prisma.user.findUnique({
      where: { id },
      include: { role: true },
    });
    if (!existing) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }

    // Self-protection rules: cannot change own role or deactivate self.
    if (existing.id === actor.id) {
      if (data.roleId && data.roleId !== existing.roleId) {
        return res.status(403).json({
          success: false,
          message: "You cannot change your own role",
        });
      }
      if (data.status === "inactive") {
        return res.status(403).json({
          success: false,
          message: "You cannot deactivate your own account",
        });
      }
    }

    // Last super_admin protection.
    if (
      existing.role.name === "super_admin" &&
      (data.status === "inactive" ||
        (data.roleId && data.roleId !== existing.roleId))
    ) {
      const remaining = await countActiveSuperAdmins(existing.id);
      if (remaining === 0) {
        return res.status(403).json({
          success: false,
          message: "Cannot remove the last active super admin",
        });
      }
    }

    const result = await prisma.$transaction(async (tx) => {
      // Validate effective role scope against effective shopId even when only
      // `shopId` or only `roleId` is updated.
      let effectiveRole = existing.role;
      if (data.roleId) {
        const newRole = await tx.role.findUnique({
          where: { id: data.roleId },
        });
        if (!newRole) {
          return validationResult(422, "Validation failed", {
            roleId: "Role not found",
          });
        }
        effectiveRole = newRole;
      }

      const finalShopId =
        data.shopId !== undefined ? data.shopId : existing.shopId;
      if (effectiveRole.scope === "shop" && !finalShopId) {
        return validationResult(422, "Validation failed", {
          shopId: "Shop is required for shop-scoped roles",
        });
      }
      if (effectiveRole.scope === "platform" && finalShopId) {
        return validationResult(422, "Validation failed", {
          shopId: "Platform roles cannot be assigned to a shop",
        });
      }
      if (data.shopId) {
        const shop = await tx.shop.findUnique({
          where: { id: data.shopId },
          select: { id: true },
        });
        if (!shop) {
          return validationResult(422, "Validation failed", {
            shopId: "Shop not found",
          });
        }
      }

      const effectiveStatus = data.status ?? existing.status;
      if (effectiveStatus === "active" && effectiveRole.name === "super_admin") {
        const otherActiveSuperAdmins = await tx.user.count({
          where: {
            status: "active",
            role: { name: "super_admin" },
            id: { not: existing.id },
          },
        });
        if (otherActiveSuperAdmins > 0) {
          return validationResult(
            409,
            "Only one active super admin is allowed.",
            { roleId: "Only one active super admin is allowed." }
          );
        }
      }

      if (
        effectiveStatus === "active" &&
        effectiveRole.name === "shop_admin" &&
        finalShopId
      ) {
        const otherActiveShopAdmins = await tx.user.count({
          where: {
            status: "active",
            role: { name: "shop_admin" },
            shopId: finalShopId,
            id: { not: existing.id },
          },
        });
        if (otherActiveShopAdmins > 0) {
          return validationResult(
            409,
            "This shop already has an active shop admin.",
            { roleId: "This shop already has an active shop admin." }
          );
        }
      }

      const updated = await tx.user.update({
        where: { id },
        data: {
          ...(data.name !== undefined && { name: data.name }),
          ...(data.mobile !== undefined && { mobile: data.mobile || null }),
          ...(data.roleId !== undefined && { roleId: data.roleId }),
          ...(data.shopId !== undefined && { shopId: data.shopId }),
          ...(data.status !== undefined && { status: data.status }),
        },
        include: { role: true, shop: true },
      });

      return { ok: true as const, updated };
    });

    if (!result.ok) {
      return res.status(result.status).json(result.body);
    }

    const updated = result.updated;
    void logAudit({
      req,
      action: data.status === "inactive" ? "user.deactivate" : "user.update",
      entityType: "user",
      entityId: updated.id,
      metadata: { changes: data },
      targetShopId: updated.shopId,
    });

    return res.json({ success: true, data: toApiShape(updated) });
  } catch (error) {
    const uniqueField = getUniqueUserField(error);
    if (uniqueField) {
      const message =
        uniqueField === "email"
          ? "This email is already registered"
          : "This mobile number is already registered";
      return res.status(409).json({
        success: false,
        message,
        errors: { [uniqueField]: message },
      });
    }

    console.error("updateUser failed:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function resetUserPassword(req: Request, res: Response) {
  const id = parseId(req.params.id);
  const parsed = resetUserPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(422).json({
      success: false,
      message: "Validation failed",
      errors: {
        password: parsed.error.issues[0]?.message ?? "Invalid password",
      },
    });
  }
  if (id === null) {
    return res.status(400).json({
      success: false,
      message: "Invalid user ID",
    });
  }
  try {
    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    const updated = await prisma.user.update({
      where: { id },
      data: { passwordHash },
      include: { role: true, shop: true },
    });

    void logAudit({
      req,
      action: "user.reset_password",
      entityType: "user",
      entityId: updated.id,
      targetShopId: updated.shopId,
    });

    return res.json({ success: true, data: toApiShape(updated) });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }
    console.error("resetUserPassword failed:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}

export async function deleteUser(req: Request, res: Response) {
  const id = parseId(req.params.id);
  const actor = req.user!;

  if (id === null) {
    return res.status(400).json({
      success: false,
      message: "Invalid user ID",
    });
  }
  if (id === actor.id) {
    return res.status(403).json({
      success: false,
      message: "You cannot delete your own account",
    });
  }
  try {
    const existing = await prisma.user.findUnique({
      where: { id },
      include: { role: true },
    });
    if (!existing) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }

    if (existing.role.name === "super_admin" && existing.status === "active") {
      const remaining = await countActiveSuperAdmins(existing.id);
      if (remaining === 0) {
        return res.status(403).json({
          success: false,
          message: "Cannot delete the last active super admin",
        });
      }
    }

    // Soft delete — hard delete is blocked to preserve audit refs.
    const updated = await prisma.user.update({
      where: { id },
      data: { status: "inactive" },
      include: { role: true, shop: true },
    });

    void logAudit({
      req,
      action: "user.delete",
      entityType: "user",
      entityId: updated.id,
      metadata: { email: existing.email },
      targetShopId: updated.shopId,
    });

    return res.json({ success: true, data: toApiShape(updated) });
  } catch (error) {
    console.error("deleteUser failed:", error);
    return res
      .status(500)
      .json({ success: false, message: "Internal server error" });
  }
}
