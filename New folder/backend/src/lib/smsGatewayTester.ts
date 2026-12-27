import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { decryptSecret } from "./crypto.js";
import { sanitizeMessage } from "./courierTester.js";

/* ================================================================
   Live test dispatcher for the shop-scoped Custom HTTP REST SMS gateway.

   Security invariants:
   - The endpoint must be a public HTTPS origin. IP literals, internal
     hostnames and any hostname resolving to a private/reserved address
     are rejected before a request is made (SSRF guard).
   - Redirects are refused so an allowed host cannot bounce the request
     to an internal address.
   - The decrypted API key only travels in request headers and is
     redacted from every returned/upstream-derived message.
   ================================================================ */

const TIMEOUT_MS = 10_000;
const BODY_SCAN_LIMIT = 64_000;
const UNSAFE_ENDPOINT_MESSAGE =
  "Endpoint URL must point to a public HTTPS host.";

export type SmsGatewayTestAccount = {
  endpointUrl: string | null;
  apiKey: string | null;
  senderId: string | null;
  authHeader: string;
};

export type SmsGatewayTestResult = {
  ok: boolean;
  status: "connected" | "error";
  message: string;
};

function normalizeHostname(hostname: string): string {
  return hostname.replace(/^\[/, "").replace(/\]$/, "").toLowerCase();
}

function ipv4Parts(address: string): number[] | null {
  const parts = address.split(".");
  if (parts.length !== 4) return null;

  const nums: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const value = Number(part);
    if (value > 255) return null;
    nums.push(value);
  }
  return nums;
}

function isForbiddenIpv4(address: string): boolean {
  const parts = ipv4Parts(address);
  if (!parts) return true;

  const a = parts[0];
  const b = parts[1];
  if (a === undefined || b === undefined) return true;

  if (a === 0) return true; // 0.0.0.0/8 (unspecified)
  if (a === 10) return true; // 10.0.0.0/8 (private)
  if (a === 127) return true; // 127.0.0.0/8 (loopback)
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 (private)
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 (private)
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
  if (a >= 224) return true; // 224.0.0.0/4 multicast + reserved/broadcast

  return false;
}

/** Converts the tail of an `::ffff:...` address to dotted IPv4 when possible. */
function embeddedIpv4(value: string): string | null {
  if (value.includes(".")) return value;

  const groups = value.split(":");
  if (groups.length !== 2) return null;

  const hi = Number.parseInt(groups[0] ?? "", 16);
  const lo = Number.parseInt(groups[1] ?? "", 16);
  if (
    !Number.isFinite(hi) ||
    !Number.isFinite(lo) ||
    hi < 0 ||
    hi > 0xffff ||
    lo < 0 ||
    lo > 0xffff
  ) {
    return null;
  }

  return `${hi >> 8}.${hi & 0xff}.${lo >> 8}.${lo & 0xff}`;
}

function isForbiddenIpv6(rawAddress: string): boolean {
  const address = rawAddress.toLowerCase().split("%")[0];
  if (!address) return true;
  if (address === "::" || address === "::1") return true;

  // IPv4-mapped (::ffff:0:0/96) and IPv4-compatible forms must inherit the
  // IPv4 private/reserved checks.
  if (address.startsWith("::ffff:")) {
    const v4 = embeddedIpv4(address.slice("::ffff:".length));
    return v4 === null || isForbiddenIpv4(v4);
  }

  const firstGroupHex = address.split(":")[0];
  if (!firstGroupHex) return false;

  const firstGroup = Number.parseInt(firstGroupHex, 16);
  if (Number.isNaN(firstGroup)) return true;

  if ((firstGroup & 0xffc0) === 0xfe80) return true; // fe80::/10 (link-local)
  if ((firstGroup & 0xfe00) === 0xfc00) return true; // fc00::/7 (unique local)
  if ((firstGroup & 0xff00) === 0xff00) return true; // ff00::/8 (multicast)

  return false;
}

function isForbiddenAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return isForbiddenIpv4(address);
  if (family === 6) return isForbiddenIpv6(address);
  return true;
}

/**
 * Validates that `rawUrl` is an HTTPS URL that resolves only to public
 * addresses. Throws a descriptive error for any SSRF-shaped target.
 */
export async function assertSafePublicHttpsUrl(
  rawUrl: string,
): Promise<string> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(UNSAFE_ENDPOINT_MESSAGE);
  }

  if (
    parsed.protocol !== "https:" ||
    parsed.username !== "" ||
    parsed.password !== ""
  ) {
    throw new Error(UNSAFE_ENDPOINT_MESSAGE);
  }

  const hostname = normalizeHostname(parsed.hostname);
  if (!hostname) throw new Error(UNSAFE_ENDPOINT_MESSAGE);

  // Refuse IP literals outright — they are never valid public gateways here.
  if (isIP(hostname) !== 0) throw new Error(UNSAFE_ENDPOINT_MESSAGE);
  if (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal")
  ) {
    throw new Error(UNSAFE_ENDPOINT_MESSAGE);
  }

  let records: Array<{ address: string; family: number }>;
  try {
    records = await lookup(hostname, { all: true });
  } catch {
    throw new Error(UNSAFE_ENDPOINT_MESSAGE);
  }

  if (records.length === 0) throw new Error(UNSAFE_ENDPOINT_MESSAGE);
  for (const record of records) {
    if (isForbiddenAddress(record.address)) {
      throw new Error(UNSAFE_ENDPOINT_MESSAGE);
    }
  }

  return parsed.toString();
}

/** Controller-facing alias so the save path and test path share one guard. */
export const assertSafeSmsEndpointUrl = assertSafePublicHttpsUrl;

function errorResult(
  message: string,
  secrets: readonly string[] = [],
): SmsGatewayTestResult {
  return {
    ok: false,
    status: "error",
    message: sanitizeMessage(message, secrets) || "SMS gateway test failed.",
  };
}

/** Sends one live test SMS. Never throws and never returns decrypted secrets. */
export async function sendTestSms(
  account: SmsGatewayTestAccount,
  mobile: string,
  message: string,
): Promise<SmsGatewayTestResult> {
  if (!account.endpointUrl) {
    return errorResult("SMS gateway endpoint URL is not configured.");
  }
  if (!account.apiKey) {
    return errorResult("SMS gateway API key is not configured.");
  }

  let apiKey: string;
  try {
    apiKey = decryptSecret(account.apiKey);
  } catch {
    return errorResult("SMS gateway API key is unreadable. Save it again.");
  }

  let safeUrl: string;
  try {
    safeUrl = await assertSafePublicHttpsUrl(account.endpointUrl);
  } catch (error) {
    return errorResult(
      error instanceof Error ? error.message : UNSAFE_ENDPOINT_MESSAGE,
    );
  }

  const headers: Record<string, string> = {
    Accept: "application/json",
    "Content-Type": "application/json",
  };
  if (account.authHeader === "x-api-key") {
    headers["X-API-Key"] = apiKey;
  } else {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  try {
    const response = await fetch(safeUrl, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers,
      body: JSON.stringify({
        to: mobile,
        message,
        ...(account.senderId ? { sender_id: account.senderId } : {}),
      }),
    });

    if (!response.ok) {
      const text = (await response.text()).slice(0, BODY_SCAN_LIMIT);
      const detail = sanitizeMessage(text, [apiKey]);
      return errorResult(
        detail || `SMS gateway responded with HTTP ${response.status}.`,
        [apiKey],
      );
    }

    return {
      ok: true,
      status: "connected",
      message: sanitizeMessage("Test SMS accepted by the SMS gateway.", [
        apiKey,
      ]),
    };
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    if (name === "TimeoutError" || name === "AbortError") {
      return errorResult(
        "SMS gateway request timed out. Please try again.",
        [apiKey],
      );
    }
    return errorResult(
      error instanceof Error
        ? error.message
        : "Could not reach the SMS gateway. Please try again.",
      [apiKey],
    );
  }
}
