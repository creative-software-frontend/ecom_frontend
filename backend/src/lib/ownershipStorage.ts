import { randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

import { parseId } from "./parseId.js";

/** Only plain `<uuid>.webp` keys are accepted — never a path. */
export const OWNERSHIP_KEY_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$/i;

const DOCUMENT_URL_PREFIX = "/api/shop/ownership/documents/";

/** Distinct error type so controllers can map bad images to 422. */
export class InvalidOwnershipImageError extends Error {
  constructor(message = "Invalid or corrupted image file.") {
    super(message);
    this.name = "InvalidOwnershipImageError";
  }
}

function ownershipDirectory(shopId: number): string {
  return path.resolve(process.cwd(), "private_uploads", "ownership", String(shopId));
}

/**
 * Accept a stored key or the API URL returned by the upload endpoint.
 * Anything else (including traversal attempts) is rejected.
 */
export function extractOwnershipKey(input: string): string | null {
  if (typeof input !== "string") return null;

  const trimmed = input.trim();
  const candidate = trimmed.startsWith(DOCUMENT_URL_PREFIX)
    ? trimmed.slice(DOCUMENT_URL_PREFIX.length)
    : trimmed;
  const normalized = candidate.toLowerCase();

  return OWNERSHIP_KEY_RE.test(normalized) ? normalized : null;
}

/**
 * Resolve a key to a file strictly inside `private_uploads/ownership/<shopId>`.
 * Returns null for invalid keys, invalid shop ids, or paths outside the root.
 */
export function resolvePrivateOwnershipFile(
  shopId: number,
  key: string,
): string | null {
  const safeShopId = parseId(shopId);
  const safeKey = extractOwnershipKey(key);
  if (safeShopId === null || safeKey === null) return null;

  const root = ownershipDirectory(safeShopId);
  const filePath = path.resolve(root, safeKey);
  return path.dirname(filePath) === root ? filePath : null;
}

/** Validate, convert to webp, and persist a KYC image in private storage. */
export async function savePrivateOwnershipImage(
  shopId: number,
  buffer: Buffer,
): Promise<string> {
  const safeShopId = parseId(shopId);
  if (safeShopId === null) {
    throw new InvalidOwnershipImageError("Invalid shop id.");
  }

  let output: Buffer;
  try {
    const metadata = await sharp(buffer).metadata();
    if (
      typeof metadata.width !== "number" ||
      typeof metadata.height !== "number" ||
      metadata.width <= 0 ||
      metadata.height <= 0
    ) {
      throw new InvalidOwnershipImageError();
    }

    output = await sharp(buffer)
      .rotate()
      .resize({
        width: 1600,
        height: 1600,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 82 })
      .toBuffer();
  } catch (error) {
    if (error instanceof InvalidOwnershipImageError) throw error;
    throw new InvalidOwnershipImageError();
  }

  const key = `${randomUUID()}.webp`;
  const directory = ownershipDirectory(safeShopId);
  await mkdir(directory, { recursive: true });
  await writeFile(path.join(directory, key), output);
  return key;
}

function isNotFound(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "ENOENT"
  );
}

export async function readPrivateOwnershipFile(
  shopId: number,
  key: string,
): Promise<Buffer | null> {
  const filePath = resolvePrivateOwnershipFile(shopId, key);
  if (filePath === null) return null;

  try {
    return await readFile(filePath);
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
}

export async function privateOwnershipFileExists(
  shopId: number,
  key: string,
): Promise<boolean> {
  const filePath = resolvePrivateOwnershipFile(shopId, key);
  if (filePath === null) return false;

  try {
    await access(filePath, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}
