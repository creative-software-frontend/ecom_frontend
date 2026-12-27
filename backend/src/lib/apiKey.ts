import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * API keys are persisted only as a SHA-256 hex digest — never in plaintext.
 * The raw key is shown to the shop admin exactly once, on generation.
 */
export function hashApiKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

/** Constant-time comparison of a raw key against a stored SHA-256 hex digest. */
export function apiKeyMatchesHash(rawKey: string, storedHex: string): boolean {
  const candidate = Buffer.from(hashApiKey(rawKey), "hex");
  const stored = Buffer.from(storedHex, "hex");
  if (candidate.length === 0 || candidate.length !== stored.length) {
    return false;
  }
  return timingSafeEqual(candidate, stored);
}

export type GeneratedApiKey = { apiKey: string; preview: string };

/** Generate a new shop API key plus the masked preview safe to persist/show. */
export function generateApiKey(): GeneratedApiKey {
  const apiKey = `dzk_live_${randomBytes(24).toString("hex")}`;
  return { apiKey, preview: `dzk_live_••••${apiKey.slice(-6)}` };
}
