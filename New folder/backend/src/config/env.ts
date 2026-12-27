import "dotenv/config";

const jwtSecret = process.env.JWT_SECRET;

if (!jwtSecret || jwtSecret.length < 32) {
  console.error("JWT_SECRET must be set and at least 32 characters long");
  process.exit(1);
}

export const JWT_SECRET = jwtSecret;
export const IS_PRODUCTION = process.env.NODE_ENV === "production";
export const CORS_ORIGINS = (process.env.CORS_ORIGIN ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter((origin) => origin.length > 0);

function parseTrustProxy(raw: string): boolean | number {
  if (raw === "" || raw === "false" || raw === "0") return false;
  if (raw === "true") return true;
  if (/^\d+$/.test(raw)) return Number(raw);
  return false;
}

export const TRUST_PROXY: boolean | number = parseTrustProxy(
  process.env.TRUST_PROXY?.trim().toLowerCase() ?? "",
);
