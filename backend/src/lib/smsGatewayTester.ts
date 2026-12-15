import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { decryptSecret } from "./crypto.js";
import { sanitizeMessage } from "./courierTester.js";
import {
  DEFAULT_SMS_REQUEST_CONFIG,
  normalizeSmsRequestConfig,
  type SmsGatewayRequestConfig,
} from "../schemas/smsGateway.schema.js";

/* ================================================================
   Live dispatcher for the shop-scoped Custom HTTP REST SMS gateway.

   Security invariants:
   - The endpoint must resolve to a public host only. IP literals,
     internal hostnames and any hostname resolving to a private,
     loopback, link-local, CGNAT, multicast, or reserved address are
     rejected before a request is made (SSRF guard).
   - Redirects are refused so an allowed host cannot bounce the request
     to an internal address.
   - Decrypted secrets only travel in request headers/body and are
     redacted from every returned/upstream-derived message.
   ================================================================ */

const TIMEOUT_MS = 10_000;
const BODY_SCAN_LIMIT = 64_000;
const UNSAFE_HTTPS_ENDPOINT_MESSAGE =
  "Endpoint URL must point to a public HTTPS host.";
const UNSAFE_HTTP_ENDPOINT_MESSAGE =
  "Endpoint URL must point to a public HTTP or HTTPS host.";

export type SmsGatewayTestAccount = {
  endpointUrl: string | null;
  apiKey: string | null;
  secretKey?: string | null;
  senderId: string | null;
  authHeader: string;
  requestConfig?: unknown;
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
 * Validates that `rawUrl` is a public HTTP(S) URL. HTTPS is always allowed;
 * HTTP is allowed only when `allowHttp` is true. IP literals, internal
 * hostnames and private/reserved DNS resolutions are rejected.
 */
export async function assertSafePublicUrl(
  rawUrl: string,
  allowHttp = false,
): Promise<string> {
  const badMessage = allowHttp
    ? UNSAFE_HTTP_ENDPOINT_MESSAGE
    : UNSAFE_HTTPS_ENDPOINT_MESSAGE;
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(badMessage);
  }

  const protocolAllowed =
    parsed.protocol === "https:" || (allowHttp && parsed.protocol === "http:");
  if (!protocolAllowed || parsed.username !== "" || parsed.password !== "") {
    throw new Error(badMessage);
  }

  const hostname = normalizeHostname(parsed.hostname);
  if (!hostname) throw new Error(badMessage);

  // Refuse IP literals outright — they are never valid public gateways here.
  if (isIP(hostname) !== 0) throw new Error(badMessage);
  if (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal")
  ) {
    throw new Error(badMessage);
  }

  let records: Array<{ address: string; family: number }>;
  try {
    records = await lookup(hostname, { all: true });
  } catch {
    throw new Error(badMessage);
  }

  if (records.length === 0) throw new Error(badMessage);
  for (const record of records) {
    if (isForbiddenAddress(record.address)) {
      throw new Error(badMessage);
    }
  }

  return parsed.toString();
}

export async function assertSafePublicHttpsUrl(rawUrl: string): Promise<string> {
  return assertSafePublicUrl(rawUrl, false);
}

/** Controller-facing alias so the save path and test path share one guard. */
export function assertSafeSmsEndpointUrl(
  rawUrl: string,
  allowHttp = false,
): Promise<string> {
  return assertSafePublicUrl(rawUrl, allowHttp);
}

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

export function formatSmsMobile(
  mobile: string,
  format: SmsGatewayRequestConfig["phoneFormat"],
): string {
  const trimmed = mobile.trim();
  const digits = trimmed.replace(/[\s-]/g, "");
  const match = digits.match(/^(?:\+?88)?(01[3-9]\d{8})$/);
  const local = match?.[1];
  if (!local) return trimmed;

  if (format === "880") return `880${local.slice(1)}`;
  if (format === "plus880") return `+880${local.slice(1)}`;
  return local;
}

function isUnsafePathSegment(segment: string): boolean {
  return (
    segment === "__proto__" ||
    segment === "prototype" ||
    segment === "constructor"
  );
}

function readJsonPath(root: unknown, dotPath: string): unknown {
  const trimmed = dotPath.trim();
  if (!trimmed) return undefined;

  let current: unknown = root;
  for (const segment of trimmed.split(".")) {
    if (!segment || isUnsafePathSegment(segment)) return undefined;
    if (!current || typeof current !== "object" || Array.isArray(current)) {
      return undefined;
    }
    const record = current as Record<string, unknown>;
    if (!Object.prototype.hasOwnProperty.call(record, segment)) return undefined;
    current = record[segment];
  }
  return current;
}

function scalarString(value: unknown): string | null {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value === "boolean") return value ? "true" : "false";
  return null;
}

function responseDetail(
  text: string,
  json: unknown,
  errorField: string,
): string | null {
  const trimmedText = text.trim();
  if (errorField.trim()) {
    const fromPath = scalarString(readJsonPath(json, errorField));
    if (fromPath) return fromPath;
  }

  if (json && typeof json === "object" && !Array.isArray(json)) {
    const record = json as Record<string, unknown>;
    for (const key of ["message", "error", "msg", "detail", "status_text"]) {
      const value = scalarString(record[key]);
      if (value) return value;
    }
  }

  return trimmedText || null;
}

function buildPayload(
  account: SmsGatewayTestAccount,
  config: SmsGatewayRequestConfig,
  mobile: string,
  message: string,
  apiKey: string,
  secretKey: string | null,
): Record<string, string> {
  const payload: Record<string, string> = {};
  const { fieldMap } = config;

  const toKey = fieldMap.to.trim();
  if (toKey) payload[toKey] = formatSmsMobile(mobile, config.phoneFormat);

  const messageKey = fieldMap.message.trim();
  if (messageKey) payload[messageKey] = message;

  const senderKey = fieldMap.senderId.trim();
  const senderId = account.senderId?.trim();
  if (senderKey && senderId) payload[senderKey] = senderId;

  if (account.authHeader === "payload") {
    const apiKeyField = fieldMap.apiKey.trim();
    if (apiKeyField) payload[apiKeyField] = apiKey;

    const secretKeyField = fieldMap.secretKey.trim();
    if (secretKey && secretKeyField) payload[secretKeyField] = secretKey;
  }

  for (const param of config.extraParams) {
    const key = param.key.trim();
    if (!key || Object.prototype.hasOwnProperty.call(payload, key)) continue;
    payload[key] = param.value;
  }

  return payload;
}

function appendPayloadToUrl(url: string, payload: Record<string, string>): string {
  const parsed = new URL(url);
  for (const [key, value] of Object.entries(payload)) {
    parsed.searchParams.append(key, value);
  }
  return parsed.toString();
}

/** Sends one live SMS. Never throws and never returns decrypted secrets. */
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

  let secretKey: string | null = null;
  if (account.secretKey) {
    try {
      secretKey = decryptSecret(account.secretKey);
    } catch {
      return errorResult(
        "SMS gateway secret key is unreadable. Save it again.",
        [apiKey],
      );
    }
  }

  const secrets = [apiKey, ...(secretKey ? [secretKey] : [])];
  const config = normalizeSmsRequestConfig(
    account.requestConfig ?? DEFAULT_SMS_REQUEST_CONFIG,
  );

  let safeUrl: string;
  try {
    safeUrl = await assertSafePublicUrl(account.endpointUrl, config.allowHttp);
  } catch (error) {
    return errorResult(
      error instanceof Error
        ? error.message
        : config.allowHttp
          ? UNSAFE_HTTP_ENDPOINT_MESSAGE
          : UNSAFE_HTTPS_ENDPOINT_MESSAGE,
      secrets,
    );
  }

  const payload = buildPayload(account, config, mobile, message, apiKey, secretKey);
  const headers: Record<string, string> = {
    Accept: "application/json",
  };

  if (account.authHeader === "x-api-key") {
    headers["X-API-Key"] = apiKey;
  } else if (account.authHeader === "bearer") {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  let requestUrl = safeUrl;
  const init: RequestInit = {
    method: config.httpMethod,
    redirect: "error",
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers,
  };

  if (config.httpMethod === "GET") {
    requestUrl = appendPayloadToUrl(safeUrl, payload);
  } else if (config.contentType === "form") {
    headers["Content-Type"] = "application/x-www-form-urlencoded";
    init.body = new URLSearchParams(payload).toString();
  } else {
    headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(payload);
  }

  try {
    const response = await fetch(requestUrl, init);
    let text = "";
    try {
      text = (await response.text()).slice(0, BODY_SCAN_LIMIT);
    } catch {
      // Some mocked/edge responses may have an unreadable body; keep going.
      text = "";
    }

    let json: unknown = null;
    if (text.trim()) {
      try {
        json = JSON.parse(text) as unknown;
      } catch {
        json = null;
      }
    }

    if (!response.ok) {
      const detail = responseDetail(text, json, config.successCheck.errorField);
      return errorResult(
        detail || `SMS gateway responded with HTTP ${response.status}.`,
        secrets,
      );
    }

    const statusField = config.successCheck.statusField.trim();
    const successValue = config.successCheck.successValue.trim();
    if (statusField && successValue) {
      if (json === null) {
        return errorResult(
          "SMS gateway response was not valid JSON, so the configured success check could not be evaluated.",
          secrets,
        );
      }
      const actual = scalarString(readJsonPath(json, statusField));
      if (actual !== successValue) {
        const detail =
          responseDetail(text, json, config.successCheck.errorField) ||
          `Provider reported ${statusField}=${actual ?? "missing"} (expected ${successValue}).`;
        return errorResult(detail, secrets);
      }
    }

    return {
      ok: true,
      status: "connected",
      message: sanitizeMessage("Test SMS accepted by the SMS gateway.", secrets),
    };
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    if (name === "TimeoutError" || name === "AbortError") {
      return errorResult(
        "SMS gateway request timed out. Please try again.",
        secrets,
      );
    }
    return errorResult(
      error instanceof Error
        ? error.message
        : "Could not reach the SMS gateway. Please try again.",
      secrets,
    );
  }
}
