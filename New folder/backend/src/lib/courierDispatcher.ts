import type { Prisma } from "../../generated/prisma/client.js";
import {
  COURIER_SLUGS,
  type CourierSlug,
} from "../schemas/courierAccount.schema.js";
import {
  assertOfficialCourierBaseUrl,
  sanitizeMessage,
} from "./courierTester.js";
import { decryptSecret, encryptSecret } from "./crypto.js";

/* ================================================================
   Courier location lookups + parcel booking.

   Security invariants:
   - account.baseUrl is NEVER used; every call resolves the official,
     environment-specific URL via assertOfficialCourierBaseUrl().
   - Decrypted credentials only live in local variables and upstream
     request headers. They are never returned or persisted.
   - Upstream payloads are redacted recursively before being stored as
     rawResponse or surfaced as an error message.
   ================================================================ */

const TIMEOUT_MS = 15_000;
const BODY_SCAN_LIMIT = 64_000;
const JSON_BODY_LIMIT = 5 * 1024 * 1024;
const MAX_JSON_KEYS = 40;
const MAX_JSON_ITEMS = 30;

export type DispatchAccount = {
  slug: string;
  isSandbox: boolean;
  apiKey: string | null;
  secretKey: string | null;
  clientId: string | null;
  clientSecret: string | null;
  username: string | null;
  password: string | null;
  storeId: string | null;
  accessToken: string | null;
  clientContext: string | null;
};

export type DispatchOrder = {
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  notes: string | null;
  courierNote: string | null;
  total: number;
  advance: number;
  paymentStatus: string;
  items: { quantity: number; product: { name: string } }[];
};

export type DispatchParams = {
  courierSlug: CourierSlug;
  cityId?: number;
  zoneId?: number;
  areaId?: number;
  areaName?: string;
  itemWeight?: number;
  note?: string;
  confirmFirst?: boolean;
};

export type CourierLocationOption = {
  id: number;
  name: string;
  districtName?: string;
};

export type CourierLocationResult = {
  ok: boolean;
  options: CourierLocationOption[];
  message: string;
  encryptedAccessToken?: string | null;
};

export type DispatchResult = {
  ok: boolean;
  message: string;
  consignmentId: string | null;
  trackingCode: string | null;
  courierStatus: string | null;
  deliveryFee: number | null;
  rawResponse: Prisma.InputJsonValue | null;
  /** Resolved by the courier (e.g. Carrybee address lookup) or supplied by the caller. */
  cityId?: number;
  zoneId?: number;
  areaId?: number;
  /** Set only when a Pathao token was issued/refreshed; already encrypted. */
  encryptedAccessToken?: string | null;
};

type ApiPayload = {
  ok: boolean;
  status: number;
  json: unknown;
  text: string;
  truncatedOrInvalidJson: boolean;
};

type Path = readonly string[];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isSupportedSlug(value: string): value is CourierSlug {
  return (COURIER_SLUGS as readonly string[]).includes(value);
}

function getAtPath(root: unknown, path: Path): unknown {
  let current = root;
  for (const segment of path) {
    if (!isRecord(current)) return undefined;
    current = current[segment];
  }
  return current;
}

function firstArray(root: unknown, paths: readonly Path[]): unknown[] | null {
  for (const path of paths) {
    const value = getAtPath(root, path);
    if (Array.isArray(value)) return value;
  }
  return null;
}

function readString(root: unknown, paths: readonly Path[]): string | null {
  for (const path of paths) {
    const value = getAtPath(root, path);
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}

function readId(root: unknown, paths: readonly Path[]): number | null {
  for (const path of paths) {
    const value = getAtPath(root, path);
    if (typeof value === "number" && Number.isSafeInteger(value) && value > 0) {
      return value;
    }
    if (typeof value === "string" && /^\d+$/.test(value.trim())) {
      const parsed = Number(value.trim());
      if (Number.isSafeInteger(parsed) && parsed > 0) return parsed;
    }
  }
  return null;
}

function readTrackingValue(
  root: unknown,
  paths: readonly Path[],
): string | null {
  for (const path of paths) {
    const value = getAtPath(root, path);
    if (
      (typeof value === "string" || typeof value === "number") &&
      String(value).trim()
    ) {
      return String(value).trim().slice(0, 120);
    }
  }
  return null;
}

async function request(url: string, init: RequestInit): Promise<ApiPayload> {
  const res = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { Accept: "application/json", ...init.headers },
  });
  const fullText = await res.text();
  const text = fullText.slice(0, BODY_SCAN_LIMIT);
  let json: unknown = null;
  let truncatedOrInvalidJson = false;

  if (fullText.trim().length > 0) {
    if (fullText.length > JSON_BODY_LIMIT) {
      truncatedOrInvalidJson = true;
    } else {
      try {
        json = JSON.parse(fullText) as unknown;
      } catch {
        json = null;
        truncatedOrInvalidJson = true;
      }
    }
  }
  return {
    ok: res.ok,
    status: res.status,
    json,
    text,
    truncatedOrInvalidJson,
  };
}

function addSecret(secrets: string[], value: string | null): string | null {
  if (!value || secrets.includes(value)) return value;
  secrets.push(value);
  return value;
}

function decryptField(value: string | null, secrets: string[]): string | null {
  if (!value) return null;
  try {
    return addSecret(secrets, decryptSecret(value));
  } catch {
    return null;
  }
}

/** Removes every known secret and every credential-looking key/value. */
function redactJson(
  value: unknown,
  secrets: readonly string[],
  depth = 0,
): Prisma.InputJsonValue | null {
  if (depth > 8) return "[truncated]";
  if (value === null || typeof value === "boolean") return value;
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === "string") {
    return sanitizeMessage(value, secrets) || null;
  }
  if (Array.isArray(value)) {
    return value
      .slice(0, MAX_JSON_ITEMS)
      .map((entry) => redactJson(entry, secrets, depth + 1))
      .filter((entry): entry is Prisma.InputJsonValue => entry !== null);
  }
  if (!isRecord(value)) return null;

  const result: Record<string, Prisma.InputJsonValue> = {};
  let count = 0;
  for (const [key, entry] of Object.entries(value)) {
    if (count >= MAX_JSON_KEYS) {
      result.__truncated__ = true;
      break;
    }
    const normalized = key.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (
      /(?:apikey|secretkey|clientsecret|accesstoken|authtoken|refreshtoken|authorization|password|bearer|credential|signature)/.test(
        normalized,
      )
    ) {
      result[key] = "[redacted]";
      count += 1;
      continue;
    }
    const safe = redactJson(entry, secrets, depth + 1);
    if (safe !== null) {
      result[key] = safe;
      count += 1;
    }
  }
  return result;
}

function errorDetail(entry: unknown): string | null {
  if (typeof entry === "string" && entry.trim()) return entry.trim();
  if (isRecord(entry)) {
    const value = entry.message ?? entry.error;
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}

function upstreamError(
  payload: ApiPayload,
  secrets: readonly string[],
): string {
  const parts: string[] = [];
  if (isRecord(payload.json)) {
    for (const key of ["message", "error"] as const) {
      const detail = errorDetail(payload.json[key]);
      if (detail) parts.push(detail);
    }
    const errors = payload.json.errors;
    if (typeof errors === "string" || isRecord(errors)) {
      const detail = errorDetail(errors);
      if (detail) parts.push(detail);
    } else if (Array.isArray(errors)) {
      for (const entry of errors) {
        const detail = errorDetail(entry);
        if (detail) parts.push(detail);
      }
    }
    for (const key of ["message", "error"] as const) {
      const detail = errorDetail(getAtPath(payload.json, ["data", key]));
      if (detail) parts.push(detail);
    }
  }
  return (
    sanitizeMessage(
      parts.join(" ") || payload.text.trim() || `HTTP ${payload.status}`,
      secrets,
    ) || `HTTP ${payload.status}`
  );
}

function safeError(error: unknown, secrets: readonly string[]): string {
  if (error instanceof Error) {
    const name = error.name;
    if (name === "TimeoutError" || name === "AbortError") {
      return "Courier API request timed out. Please try again.";
    }
    if (
      error.message.includes("not configured") ||
      error.message.includes("Sandbox mode is not available")
    ) {
      return sanitizeMessage(error.message, secrets);
    }
  }
  return "Could not reach the courier API. Please try again.";
}

function locationFailure(message: string): CourierLocationResult {
  return { ok: false, options: [], message: sanitizeMessage(message) };
}

function dispatchFailure(
  message: string,
  rawResponse: Prisma.InputJsonValue | null = null,
): DispatchResult {
  return {
    ok: false,
    message: sanitizeMessage(message),
    consignmentId: null,
    trackingCode: null,
    courierStatus: null,
    deliveryFee: null,
    rawResponse,
  };
}

function optionFrom(value: unknown): CourierLocationOption | null {
  if (!isRecord(value)) return null;
  const id = readId(value, [
    ["id"],
    ["city_id"],
    ["zone_id"],
    ["area_id"],
    ["value"],
  ]);
  const name = readString(value, [
    ["name"],
    ["city_name"],
    ["zone_name"],
    ["area_name"],
    ["title"],
    ["label"],
  ]);
  if (id === null || !name) return null;
  const district = readString(value, [
    ["districtName"],
    ["district_name"],
    ["division_name"],
  ]);
  return {
    id,
    name: name.slice(0, 150),
    ...(district ? { districtName: district.slice(0, 150) } : {}),
  };
}

function optionsFrom(root: unknown, paths: readonly Path[]) {
  const entries = firstArray(root, paths) ?? [];
  const options: CourierLocationOption[] = [];
  const seen = new Set<number>();
  for (const entry of entries) {
    const option = optionFrom(entry);
    if (option && !seen.has(option.id)) {
      seen.add(option.id);
      options.push(option);
    }
  }
  return options;
}

/* ---------------------------------------------------------------- */
/* Pathao token + request helpers                                   */
/* ---------------------------------------------------------------- */

async function issuePathaoToken(
  account: DispatchAccount,
  baseUrl: string,
  clientSecret: string,
  password: string,
  secrets: string[],
): Promise<string | null> {
  if (!account.clientId) return null;
  const payload = await request(`${baseUrl}/aladdin/api/v1/issue-token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_id: account.clientId,
      client_secret: clientSecret,
      username: account.username,
      password,
      grant_type: "password",
    }),
  });
  if (!payload.ok) return null;
  const token = readString(payload.json, [
    ["access_token"],
    ["data", "access_token"],
    ["data", "data", "access_token"],
  ]);
  return token ? addSecret(secrets, token) : null;
}

async function pathaoCall(
  account: DispatchAccount,
  baseUrl: string,
  path: string,
  method: "GET" | "POST",
  body: unknown,
  accessToken: string | null,
  secrets: string[],
): Promise<{ payload: ApiPayload; newToken: string | null }> {
  const clientSecret = decryptField(account.clientSecret, secrets);
  const password = decryptField(account.password, secrets);
  if (!account.clientId || !clientSecret || !password) {
    throw new Error("Pathao credentials are unavailable.");
  }

  const send = (token: string) =>
    request(`${baseUrl}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });

  let token = accessToken;
  let newToken: string | null = null;
  if (!token) {
    token = await issuePathaoToken(
      account,
      baseUrl,
      clientSecret,
      password,
      secrets,
    );
    if (!token) throw new Error("Pathao did not return an access token.");
    newToken = token;
  }

  let payload = await send(token);
  if (payload.status === 401) {
    const refreshed = await issuePathaoToken(
      account,
      baseUrl,
      clientSecret,
      password,
      secrets,
    );
    if (!refreshed) return { payload, newToken };
    addSecret(secrets, refreshed);
    token = refreshed;
    newToken = refreshed;
    payload = await send(token);
  }
  return { payload, newToken };
}

/**
 * Issues a Pathao token ONCE when none is stored. Bulk dispatch calls this
 * before starting concurrent workers so they cannot stampede /issue-token.
 */
export async function ensurePathaoAccessToken(
  account: DispatchAccount,
): Promise<{ token: string | null; encryptedAccessToken: string | null }> {
  const secrets: string[] = [];
  try {
    if (!isSupportedSlug(account.slug)) {
      return { token: null, encryptedAccessToken: null };
    }
    const baseUrl = assertOfficialCourierBaseUrl("pathao", account.isSandbox);

    if (account.accessToken) {
      const existing = decryptField(account.accessToken, secrets);
      if (existing) return { token: existing, encryptedAccessToken: null };
    }

    const clientSecret = decryptField(account.clientSecret, secrets);
    const password = decryptField(account.password, secrets);
    if (!account.clientId || !clientSecret || !password) {
      return { token: null, encryptedAccessToken: null };
    }
    const token = await issuePathaoToken(
      account,
      baseUrl,
      clientSecret,
      password,
      secrets,
    );
    return token
      ? { token, encryptedAccessToken: encryptSecret(token) }
      : { token: null, encryptedAccessToken: null };
  } catch {
    return { token: null, encryptedAccessToken: null };
  }
}

/* ---------------------------------------------------------------- */
/* Location lookups                                                 */
/* ---------------------------------------------------------------- */

export async function fetchCourierCities(
  account: DispatchAccount,
): Promise<CourierLocationResult> {
  const secrets: string[] = [];
  try {
    if (!isSupportedSlug(account.slug)) {
      return locationFailure("Unsupported courier.");
    }
    const baseUrl = assertOfficialCourierBaseUrl(
      account.slug,
      account.isSandbox,
    );

    if (account.slug === "pathao") {
      const token = decryptField(account.accessToken, secrets);
      const { payload, newToken } = await pathaoCall(
        account,
        baseUrl,
        "/aladdin/api/v1/city-list",
        "GET",
        undefined,
        token,
        secrets,
      );
      if (!payload.ok) {
        return {
          ...locationFailure(upstreamError(payload, secrets)),
          ...(newToken
            ? { encryptedAccessToken: encryptSecret(newToken) }
            : {}),
        };
      }
      if (payload.truncatedOrInvalidJson || payload.json === null) {
        return {
          ...locationFailure(
            "Pathao returned an invalid or oversized response.",
          ),
          ...(newToken
            ? { encryptedAccessToken: encryptSecret(newToken) }
            : {}),
        };
      }
      return {
        ok: true,
        options: optionsFrom(payload.json, [["data", "data"], ["data"], []]),
        message: "Cities loaded.",
        ...(newToken ? { encryptedAccessToken: encryptSecret(newToken) } : {}),
      };
    }

    if (account.slug === "carrybee") {
      const clientSecret = decryptField(account.clientSecret, secrets);
      if (!account.clientId || !clientSecret || !account.clientContext) {
        return locationFailure("Carrybee credentials are unavailable.");
      }
      const payload = await request(`${baseUrl}/api/v2/cities`, {
        method: "GET",
        headers: {
          "Client-ID": account.clientId,
          "Client-Secret": clientSecret,
          "Client-Context": account.clientContext,
        },
      });
      if (!payload.ok) return locationFailure(upstreamError(payload, secrets));
      if (payload.truncatedOrInvalidJson || payload.json === null) {
        return locationFailure(
          "Carrybee returned an invalid or oversized response.",
        );
      }
      return {
        ok: true,
        options: optionsFrom(payload.json, [
          ["data", "cities"],
          ["data", "data"],
          ["cities"],
          ["data"],
          [],
        ]),
        message: "Cities loaded.",
      };
    }

    return locationFailure("City lookup is not available for this courier.");
  } catch (error) {
    return locationFailure(safeError(error, secrets));
  }
}

export async function fetchCourierZones(
  account: DispatchAccount,
  cityId: number,
): Promise<CourierLocationResult> {
  const secrets: string[] = [];
  try {
    if (!isSupportedSlug(account.slug)) {
      return locationFailure("Unsupported courier.");
    }
    const baseUrl = assertOfficialCourierBaseUrl(
      account.slug,
      account.isSandbox,
    );

    if (account.slug === "pathao") {
      const token = decryptField(account.accessToken, secrets);
      const { payload, newToken } = await pathaoCall(
        account,
        baseUrl,
        `/aladdin/api/v1/cities/${cityId}/zone-list`,
        "GET",
        undefined,
        token,
        secrets,
      );
      if (!payload.ok) {
        return {
          ...locationFailure(upstreamError(payload, secrets)),
          ...(newToken
            ? { encryptedAccessToken: encryptSecret(newToken) }
            : {}),
        };
      }
      if (payload.truncatedOrInvalidJson || payload.json === null) {
        return {
          ...locationFailure(
            "Pathao returned an invalid or oversized response.",
          ),
          ...(newToken
            ? { encryptedAccessToken: encryptSecret(newToken) }
            : {}),
        };
      }
      return {
        ok: true,
        options: optionsFrom(payload.json, [
          ["data", "data"],
          ["data", "zones"],
          ["data"],
          [],
        ]),
        message: "Zones loaded.",
        ...(newToken ? { encryptedAccessToken: encryptSecret(newToken) } : {}),
      };
    }

    if (account.slug === "carrybee") {
      const clientSecret = decryptField(account.clientSecret, secrets);
      if (!account.clientId || !clientSecret || !account.clientContext) {
        return locationFailure("Carrybee credentials are unavailable.");
      }
      const payload = await request(
        `${baseUrl}/api/v2/cities/${cityId}/zones`,
        {
          method: "GET",
          headers: {
            "Client-ID": account.clientId,
            "Client-Secret": clientSecret,
            "Client-Context": account.clientContext,
          },
        },
      );
      if (!payload.ok) return locationFailure(upstreamError(payload, secrets));
      if (payload.truncatedOrInvalidJson || payload.json === null) {
        return locationFailure(
          "Carrybee returned an invalid or oversized response.",
        );
      }
      return {
        ok: true,
        options: optionsFrom(payload.json, [
          ["data", "zones"],
          ["data", "data"],
          ["zones"],
          ["data"],
          [],
        ]),
        message: "Zones loaded.",
      };
    }

    return locationFailure("Zone lookup is not available for this courier.");
  } catch (error) {
    return locationFailure(safeError(error, secrets));
  }
}

export async function fetchCourierAreas(
  account: DispatchAccount,
  params: { cityId?: number; zoneId?: number },
): Promise<CourierLocationResult> {
  const secrets: string[] = [];
  try {
    if (!isSupportedSlug(account.slug)) {
      return locationFailure("Unsupported courier.");
    }
    const baseUrl = assertOfficialCourierBaseUrl(
      account.slug,
      account.isSandbox,
    );

    if (account.slug === "pathao") {
      if (!params.zoneId) {
        return locationFailure("Zone is required to load areas.");
      }
      const token = decryptField(account.accessToken, secrets);
      const { payload, newToken } = await pathaoCall(
        account,
        baseUrl,
        `/aladdin/api/v1/zones/${params.zoneId}/area-list`,
        "GET",
        undefined,
        token,
        secrets,
      );
      if (!payload.ok) {
        return {
          ...locationFailure(upstreamError(payload, secrets)),
          ...(newToken
            ? { encryptedAccessToken: encryptSecret(newToken) }
            : {}),
        };
      }
      if (payload.truncatedOrInvalidJson || payload.json === null) {
        return {
          ...locationFailure(
            "Pathao returned an invalid or oversized response.",
          ),
          ...(newToken
            ? { encryptedAccessToken: encryptSecret(newToken) }
            : {}),
        };
      }
      return {
        ok: true,
        options: optionsFrom(payload.json, [
          ["data", "data"],
          ["data", "areas"],
          ["data"],
          [],
        ]),
        message: "Areas loaded.",
        ...(newToken ? { encryptedAccessToken: encryptSecret(newToken) } : {}),
      };
    }

    if (account.slug === "carrybee") {
      if (!params.cityId || !params.zoneId) {
        return locationFailure("City and zone are required to load areas.");
      }
      const clientSecret = decryptField(account.clientSecret, secrets);
      if (!account.clientId || !clientSecret || !account.clientContext) {
        return locationFailure("Carrybee credentials are unavailable.");
      }
      const payload = await request(
        `${baseUrl}/api/v2/cities/${params.cityId}/zones/${params.zoneId}/areas`,
        {
          method: "GET",
          headers: {
            "Client-ID": account.clientId,
            "Client-Secret": clientSecret,
            "Client-Context": account.clientContext,
          },
        },
      );
      if (!payload.ok) return locationFailure(upstreamError(payload, secrets));
      if (payload.truncatedOrInvalidJson || payload.json === null) {
        return locationFailure(
          "Carrybee returned an invalid or oversized response.",
        );
      }
      return {
        ok: true,
        options: optionsFrom(payload.json, [
          ["data", "areas"],
          ["data", "data"],
          ["areas"],
          ["data"],
          [],
        ]),
        message: "Areas loaded.",
      };
    }

    if (account.slug === "redx") {
      const accessToken = decryptField(account.accessToken, secrets);
      if (!accessToken)
        return locationFailure("RedX access token is unavailable.");
      const payload = await request(`${baseUrl}/areas`, {
        method: "GET",
        headers: { "API-ACCESS-TOKEN": `Bearer ${accessToken}` },
      });
      if (!payload.ok) return locationFailure(upstreamError(payload, secrets));
      if (payload.truncatedOrInvalidJson || payload.json === null) {
        return locationFailure(
          "RedX returned an invalid or oversized response.",
        );
      }
      return {
        ok: true,
        options: optionsFrom(payload.json, [
          ["areas"],
          ["data", "areas"],
          ["data", "data"],
          ["data"],
          [],
        ]),
        message: "Areas loaded.",
      };
    }

    return locationFailure("Area lookup is not available for this courier.");
  } catch (error) {
    return locationFailure(safeError(error, secrets));
  }
}

/* ---------------------------------------------------------------- */
/* Parcel booking                                                   */
/* ---------------------------------------------------------------- */

function codAmount(order: DispatchOrder): number {
  if (order.paymentStatus === "paid") return 0;
  return Math.max(0, order.total - (order.advance ?? 0));
}

function itemCount(order: DispatchOrder): number {
  return Math.max(
    1,
    order.items.reduce((sum, item) => sum + item.quantity, 0),
  );
}

function itemDescription(order: DispatchOrder): string {
  return order.items
    .map((item) => `${item.product.name} x${item.quantity}`)
    .join(", ")
    .slice(0, 200);
}

function noteFor(order: DispatchOrder, params: DispatchParams): string {
  return params.note || order.courierNote || order.notes || "";
}

async function dispatchSteadfast(
  account: DispatchAccount,
  baseUrl: string,
  order: DispatchOrder,
  params: DispatchParams,
  secrets: string[],
): Promise<DispatchResult> {
  const apiKey = decryptField(account.apiKey, secrets);
  const secretKey = decryptField(account.secretKey, secrets);
  if (!apiKey || !secretKey) {
    return dispatchFailure("Steadfast credentials are unavailable.");
  }

  const payload = await request(`${baseUrl}/create_order`, {
    method: "POST",
    headers: {
      "Api-Key": apiKey,
      "Secret-Key": secretKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      invoice: order.orderNumber,
      recipient_name: order.customerName,
      recipient_phone: order.customerPhone,
      recipient_address: order.customerAddress,
      cod_amount: codAmount(order),
      note: noteFor(order, params),
    }),
  });
  const rawResponse = redactJson(payload.json, secrets);
  if (!payload.ok) {
    return dispatchFailure(upstreamError(payload, secrets), rawResponse);
  }

  const consignment = getAtPath(payload.json, ["consignment"]);
  const consignmentId =
    readTrackingValue(consignment, [["consignment_id"]]) ??
    readTrackingValue(payload.json, [
      ["consignment_id"],
      ["data", "consignment_id"],
    ]);
  const trackingCode =
    readTrackingValue(consignment, [["tracking_code"]]) ??
    readTrackingValue(payload.json, [
      ["tracking_code"],
      ["data", "tracking_code"],
    ]) ??
    consignmentId;
  if (!consignmentId) {
    return dispatchFailure(
      "Steadfast did not return a consignment ID.",
      rawResponse,
    );
  }

  return {
    ok: true,
    message: "Parcel booked with Steadfast.",
    consignmentId,
    trackingCode,
    courierStatus:
      readString(consignment, [["status"]]) ??
      readString(payload.json, [["status"], ["data", "status"]]),
    deliveryFee:
      readId(payload.json, [["delivery_fee"], ["data", "delivery_fee"]]) ??
      null,
    rawResponse,
  };
}

async function dispatchPathao(
  account: DispatchAccount,
  baseUrl: string,
  order: DispatchOrder,
  params: DispatchParams,
  secrets: string[],
): Promise<DispatchResult> {
  if (!account.storeId) {
    return dispatchFailure("Store is required for Pathao.");
  }

  const token = decryptField(account.accessToken, secrets);
  const { payload, newToken } = await pathaoCall(
    account,
    baseUrl,
    "/aladdin/api/v1/orders",
    "POST",
    {
      store_id: Number(account.storeId),
      merchant_order_id: order.orderNumber,
      recipient_name: order.customerName,
      recipient_phone: order.customerPhone,
      recipient_address: order.customerAddress,
      ...(params.cityId && params.cityId > 0
        ? { recipient_city: params.cityId }
        : {}),
      ...(params.zoneId && params.zoneId > 0
        ? { recipient_zone: params.zoneId }
        : {}),
      ...(params.areaId && params.areaId > 0
        ? { recipient_area: params.areaId }
        : {}),
      delivery_type: 48,
      item_type: 2,
      special_instruction: params.note || order.courierNote || "",
      item_quantity: itemCount(order),
      item_weight: Math.min(10, Math.max(0.5, params.itemWeight ?? 0.5)),
      amount_to_collect: codAmount(order),
      item_description: itemDescription(order),
    },
    token,
    secrets,
  );
  const rawResponse = redactJson(payload.json, secrets);
  const encryptedAccessToken = newToken ? encryptSecret(newToken) : undefined;
  if (!payload.ok) {
    return {
      ...dispatchFailure(upstreamError(payload, secrets), rawResponse),
      ...(encryptedAccessToken ? { encryptedAccessToken } : {}),
    };
  }

  const consignmentId = readTrackingValue(payload.json, [
    ["data", "consignment_id"],
    ["consignment_id"],
  ]);
  if (!consignmentId) {
    return {
      ...dispatchFailure(
        "Pathao did not return a consignment ID.",
        rawResponse,
      ),
      ...(encryptedAccessToken ? { encryptedAccessToken } : {}),
    };
  }
  return {
    ok: true,
    message: "Parcel booked with Pathao.",
    consignmentId,
    trackingCode:
      readTrackingValue(payload.json, [
        ["data", "tracking_code"],
        ["tracking_code"],
      ]) ?? consignmentId,
    courierStatus:
      readString(payload.json, [["data", "order_status"], ["order_status"]]) ??
      null,
    deliveryFee:
      readId(payload.json, [["data", "delivery_fee"], ["delivery_fee"]]) ??
      null,
    rawResponse,
    ...(encryptedAccessToken ? { encryptedAccessToken } : {}),
  };
}

async function dispatchRedx(
  account: DispatchAccount,
  baseUrl: string,
  order: DispatchOrder,
  params: DispatchParams,
  secrets: string[],
): Promise<DispatchResult> {
  const accessToken = decryptField(account.accessToken, secrets);
  if (!accessToken) return dispatchFailure("RedX access token is unavailable.");
  if (!params.areaId || !params.areaName) {
    return dispatchFailure("Delivery area is required for RedX.");
  }

  const payload = await request(`${baseUrl}/parcel`, {
    method: "POST",
    headers: {
      "API-ACCESS-TOKEN": `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      customer_name: order.customerName,
      customer_phone: order.customerPhone,
      delivery_area: params.areaName,
      delivery_area_id: params.areaId,
      customer_address: order.customerAddress,
      merchant_invoice_id: order.orderNumber,
      ...(account.storeId
        ? {
            pickup_store_id: /^\d+$/.test(account.storeId.trim())
              ? Number(account.storeId.trim())
              : account.storeId.trim(),
          }
        : {}),
      cash_collection_amount: codAmount(order),
      parcel_weight: Math.round((params.itemWeight ?? 0.5) * 1000),
      instruction: params.note || order.courierNote || "",
      value: Math.max(0, order.total),
    }),
  });
  const rawResponse = redactJson(payload.json, secrets);
  if (!payload.ok) {
    return dispatchFailure(upstreamError(payload, secrets), rawResponse);
  }

  const trackingId = readTrackingValue(payload.json, [
    ["tracking_id"],
    ["data", "tracking_id"],
    ["parcel", "tracking_id"],
  ]);
  if (!trackingId) {
    return dispatchFailure("RedX did not return a tracking ID.", rawResponse);
  }
  return {
    ok: true,
    message: "Parcel booked with RedX.",
    consignmentId: trackingId,
    trackingCode: trackingId,
    courierStatus:
      readString(payload.json, [["status"], ["data", "status"]]) ?? null,
    deliveryFee:
      readId(payload.json, [["delivery_fee"], ["data", "delivery_fee"]]) ??
      null,
    rawResponse,
  };
}

/** Best-effort auto-resolution. An unresolved lookup never blocks booking. */
export async function lookupCarrybeeAddress(
  account: DispatchAccount,
  address: string,
): Promise<{ cityId?: number; zoneId?: number }> {
  const query = address.trim();
  if (query.length < 10) return {};
  const secrets: string[] = [];
  try {
    const baseUrl = assertOfficialCourierBaseUrl("carrybee", account.isSandbox);
    const clientSecret = decryptField(account.clientSecret, secrets);
    if (!account.clientId || !clientSecret || !account.clientContext) return {};

    const payload = await request(`${baseUrl}/api/v2/address-details`, {
      method: "POST",
      headers: {
        "Client-ID": account.clientId,
        "Client-Secret": clientSecret,
        "Client-Context": account.clientContext,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ query }),
    });
    if (!payload.ok) return {};

    const cityId = readId(payload.json, [
      ["city_id"],
      ["data", "city_id"],
      ["data", "data", "city_id"],
    ]);
    const zoneId = readId(payload.json, [
      ["zone_id"],
      ["data", "zone_id"],
      ["data", "data", "zone_id"],
    ]);
    return {
      ...(cityId ? { cityId } : {}),
      ...(zoneId ? { zoneId } : {}),
    };
  } catch {
    return {};
  }
}

async function dispatchCarrybee(
  account: DispatchAccount,
  baseUrl: string,
  order: DispatchOrder,
  params: DispatchParams,
  secrets: string[],
): Promise<DispatchResult> {
  const clientSecret = decryptField(account.clientSecret, secrets);
  if (!account.clientId || !clientSecret || !account.clientContext) {
    return dispatchFailure("Carrybee credentials are unavailable.");
  }
  if (!account.storeId) {
    return dispatchFailure("Store is required for Carrybee.");
  }

  let cityId = params.cityId;
  let zoneId = params.zoneId;
  const areaId = params.areaId;
  if (!cityId && !zoneId) {
    const resolved = await lookupCarrybeeAddress(
      account,
      order.customerAddress,
    );
    cityId = resolved.cityId;
    zoneId = resolved.zoneId;
  }
  const location = {
    ...(cityId && cityId > 0 ? { cityId } : {}),
    ...(zoneId && zoneId > 0 ? { zoneId } : {}),
    ...(areaId && areaId > 0 ? { areaId } : {}),
  };

  const payload = await request(`${baseUrl}/api/v2/orders`, {
    method: "POST",
    headers: {
      "Client-ID": account.clientId,
      "Client-Secret": clientSecret,
      "Client-Context": account.clientContext,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      store_id: account.storeId,
      merchant_order_id: order.orderNumber.slice(0, 49),
      delivery_type: 1,
      product_type: 1,
      recipient_phone: order.customerPhone,
      recipient_name: order.customerName.slice(0, 99),
      recipient_address: order.customerAddress.slice(0, 200),
      ...(cityId && cityId > 0 ? { city_id: cityId } : {}),
      ...(zoneId && zoneId > 0 ? { zone_id: zoneId } : {}),
      ...(areaId && areaId > 0 ? { area_id: areaId } : {}),
      item_weight: Math.min(
        25000,
        Math.max(1, Math.round((params.itemWeight ?? 0.5) * 1000)),
      ),
      item_quantity: Math.min(200, itemCount(order)),
      collectable_amount: Math.min(100000, codAmount(order)),
      special_instruction: noteFor(order, params).slice(0, 250),
      product_description: itemDescription(order).slice(0, 250),
    }),
  });
  const rawResponse = redactJson(payload.json, secrets);
  if (!payload.ok) {
    return {
      ...dispatchFailure(upstreamError(payload, secrets), rawResponse),
      ...location,
    };
  }

  const consignmentId =
    readTrackingValue(payload.json, [
      ["order", "consignment_id"],
      ["consignment_id"],
      ["data", "order", "consignment_id"],
      ["data", "consignment_id"],
    ]) ?? null;
  const trackingCode =
    readTrackingValue(payload.json, [
      ["tracking_code"],
      ["order", "tracking_code"],
      ["data", "tracking_code"],
      ["data", "order", "tracking_code"],
    ]) ?? consignmentId;
  if (!consignmentId) {
    return dispatchFailure(
      "Carrybee did not return a consignment ID.",
      rawResponse,
    );
  }
  return {
    ok: true,
    message: "Parcel booked with Carrybee.",
    consignmentId,
    trackingCode,
    courierStatus:
      readString(payload.json, [
        ["order", "status"],
        ["status"],
        ["data", "order", "status"],
        ["data", "status"],
      ]) ?? null,
    deliveryFee:
      readId(payload.json, [
        ["order", "delivery_fee"],
        ["delivery_fee"],
        ["data", "delivery_fee"],
      ]) ?? null,
    rawResponse,
    ...location,
  };
}

export type SteadfastBulkEntry = {
  order: DispatchOrder;
  params: DispatchParams;
};

export type SteadfastBulkResult = DispatchResult & { invoice: string };

/**
 * Steadfast's native synchronous bulk endpoint. A transport-level failure
 * (401, timeout, ...) fails every entry; a per-item `error` fails only that
 * order. There is deliberately no 401 retry.
 */
export async function dispatchSteadfastBulk(
  account: DispatchAccount,
  entries: SteadfastBulkEntry[],
): Promise<SteadfastBulkResult[]> {
  const secrets: string[] = [];
  const failure = (
    entry: SteadfastBulkEntry,
    message: string,
    rawResponse: Prisma.InputJsonValue | null = null,
  ): SteadfastBulkResult => ({
    ...dispatchFailure(message, rawResponse),
    invoice: entry.order.orderNumber,
  });

  if (entries.length === 0) return [];

  try {
    const apiKey = decryptField(account.apiKey, secrets);
    const secretKey = decryptField(account.secretKey, secrets);
    if (!apiKey || !secretKey) {
      return entries.map((entry) =>
        failure(entry, "Steadfast credentials are unavailable."),
      );
    }
    const baseUrl = assertOfficialCourierBaseUrl(
      "steadfast",
      account.isSandbox,
    );
    const invoices = entries.map((entry) =>
      entry.order.orderNumber.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 100),
    );

    const payload = await request(
      `${baseUrl}/create_order/bulk-order/extended`,
      {
        method: "POST",
        headers: {
          "Api-Key": apiKey,
          "Secret-Key": secretKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          data: entries.map((entry, index) => ({
            invoice: invoices[index],
            recipient_name: entry.order.customerName.slice(0, 100),
            recipient_phone: entry.order.customerPhone,
            recipient_address: entry.order.customerAddress.slice(0, 490),
            cod_amount: codAmount(entry.order),
            note: noteFor(entry.order, entry.params).slice(0, 480),
            item_description: itemDescription(entry.order).slice(0, 255),
          })),
        }),
      },
    );
    const rawResponse = redactJson(payload.json, secrets);
    if (!payload.ok) {
      return entries.map((entry) =>
        failure(entry, upstreamError(payload, secrets), rawResponse),
      );
    }
    const responseStatus = isRecord(payload.json)
      ? payload.json.status
      : undefined;
    if (
      responseStatus !== undefined &&
      responseStatus !== 200 &&
      responseStatus !== "200"
    ) {
      return entries.map((entry) =>
        failure(entry, upstreamError(payload, secrets), rawResponse),
      );
    }

    const rows =
      firstArray(payload.json, [["data"], ["data", "orders"], ["orders"]]) ??
      [];

    return entries.map((entry, index) => {
      const invoice = invoices[index] ?? entry.order.orderNumber;
      const row =
        rows.find(
          (candidate) =>
            isRecord(candidate) &&
            readTrackingValue(candidate, [["invoice"]]) === invoice,
        ) ?? rows[index];
      const itemRaw = isRecord(row) ? redactJson(row, secrets) : rawResponse;
      const status = readString(row, [["status"]])?.toLowerCase() ?? "";
      if (status !== "success") {
        return failure(
          entry,
          readString(row, [["error"], ["message"]]) ??
            "Steadfast rejected this order.",
          itemRaw,
        );
      }
      const consignmentId = readTrackingValue(row, [
        ["consignment_id"],
        ["data", "consignment_id"],
        ["consignmentId"],
      ]);
      if (!consignmentId) {
        return failure(
          entry,
          "Steadfast did not return a consignment ID for this invoice.",
          itemRaw,
        );
      }
      return {
        ok: true,
        message: "Parcel booked with Steadfast.",
        consignmentId,
        trackingCode:
          readTrackingValue(row, [
            ["tracking_code"],
            ["data", "tracking_code"],
          ]) ?? consignmentId,
        courierStatus: status || null,
        deliveryFee:
          readId(row, [["delivery_fee"], ["data", "delivery_fee"]]) ?? null,
        rawResponse: itemRaw,
        invoice,
      };
    });
  } catch (error) {
    const message = safeError(error, secrets);
    return entries.map((entry) => failure(entry, message));
  }
}

/** Never throws and never returns decrypted credentials. */
export async function dispatchToCourier(
  account: DispatchAccount,
  order: DispatchOrder,
  params: DispatchParams,
): Promise<DispatchResult> {
  const secrets: string[] = [];
  try {
    if (!isSupportedSlug(account.slug)) {
      return dispatchFailure("Unsupported courier.");
    }
    const baseUrl = assertOfficialCourierBaseUrl(
      account.slug,
      account.isSandbox,
    );
    switch (account.slug) {
      case "steadfast":
        return await dispatchSteadfast(
          account,
          baseUrl,
          order,
          params,
          secrets,
        );
      case "pathao":
        return await dispatchPathao(account, baseUrl, order, params, secrets);
      case "redx":
        return await dispatchRedx(account, baseUrl, order, params, secrets);
      case "carrybee":
        return await dispatchCarrybee(account, baseUrl, order, params, secrets);
    }
  } catch (error) {
    return dispatchFailure(safeError(error, secrets));
  }
}
