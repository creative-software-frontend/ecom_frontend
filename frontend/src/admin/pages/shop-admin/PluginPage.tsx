import { useState } from "react"
import { useSearchParams } from "react-router"
import {
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  KeyRound,
  Link as LinkIcon,
  Puzzle,
  RefreshCw,
  ShieldCheck,
  Terminal,
  Trash2,
} from "lucide-react"
import { ErrorState } from "../../components/common/ErrorState"
import { InlineNotice } from "../../components/common/InlineNotice"
import { LoadingState } from "../../components/common/LoadingState"
import { ConfirmationDialog } from "../../components/common/ConfirmationDialog"
import { SettingsCard } from "../../components/settings/SettingsLayout"
import { CopyableField } from "../../components/settings/CopyableField"
import {
  useGenerateShopApiKeyMutation,
  useRevokeShopApiKeyMutation,
  useShopApiKeyQuery,
} from "../../hooks/useSettingsQuery"
import { useAuth } from "../../auth/AuthProvider"
import { can } from "../../lib/permissions"
import { getErrorMessage } from "../../lib/errors"
import { formatTimestamp } from "../../lib/formatTime"
import { WORDPRESS_Plugin_URL } from "@/lib/appConfig"

/* ================================================================
   Plugin & API — shop-scoped WordPress/WooCommerce integration
   and API documentation.
   ================================================================ */

type TabKey = "api" | "docs"

type Notice = { variant: "success" | "error"; message: string } | null

const TABS: { id: TabKey; label: string; icon: typeof Puzzle }[] = [
  { id: "api", label: "API & Plugin", icon: Puzzle },
  { id: "docs", label: "API Documentation", icon: Terminal },
]

const CARD_TITLE_CLASS = "text-sm font-semibold text-(--text-primary)"
const MUTED_TEXT_CLASS = "text-xs text-(--text-muted)"

/* ================================================================
   Reusable code primitives
   ================================================================ */

function CopyCodeBlock({ label, code }: { label: string; code: string }) {
  const [copied, setCopied] = useState(false)

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      // Clipboard unavailable (insecure context, permission denied) — silent fail.
    }
  }

  return (
    <div className="overflow-hidden rounded-md border border-(--border-light)">
      <div className="flex items-center justify-between gap-2 border-b border-(--border-light) bg-(--bg-surface) px-3 py-1.5">
        <span className="font-mono text-xs font-medium text-(--text-muted)">
          {label}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex h-6 shrink-0 items-center gap-1 rounded px-1.5 text-xs font-medium text-(--text-muted) transition-colors hover:bg-(--bg-surface-hover) hover:text-(--text-primary)"
          aria-label={`Copy ${label}`}
        >
          {copied ? (
            <>
              <Check className="size-3.5 text-(--status-delivered-text)" />
              <span className="text-(--status-delivered-text)">Copied</span>
            </>
          ) : (
            <>
              <Copy className="size-3.5" />
              Copy
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto bg-(--bg-app) p-3 font-mono text-xs leading-relaxed text-(--text-primary) tabular-nums">
        <code>{code}</code>
      </pre>
    </div>
  )
}

type ParamRow = { name: string; type: string; description: string }

function ParamsTable({
  title,
  rows,
}: {
  title: string
  rows: readonly ParamRow[]
}) {
  return (
    <div>
      <p className="mb-1.5 text-xs font-semibold tracking-wider text-(--text-muted) uppercase">
        {title}
      </p>
      <div className="overflow-x-auto rounded-md border border-(--border-light)">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="bg-(--bg-table-header) text-(--text-muted)">
            <tr>
              <th className="border-b border-(--border-light) px-3 py-2 font-semibold">
                Field
              </th>
              <th className="border-b border-(--border-light) px-3 py-2 font-semibold">
                Type
              </th>
              <th className="border-b border-(--border-light) px-3 py-2 font-semibold">
                Notes
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row.name}
                className="border-b border-(--border-light) last:border-b-0"
              >
                <td className="px-3 py-2 font-mono text-(--text-primary) tabular-nums">
                  {row.name}
                </td>
                <td className="px-3 py-2 whitespace-nowrap text-(--text-muted)">
                  {row.type}
                </td>
                <td className="px-3 py-2 text-(--text-primary)">
                  {row.description}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

/* ================================================================
   API & Plugin tab
   ================================================================ */

function PluginCard({ onOpenDocs }: { onOpenDocs: () => void }) {
  return (
    <SettingsCard
      title="WordPress / WooCommerce Plugin"
      description="Sync your DZKOM catalog and orders with WordPress using the official plugin."
    >
      <div className="space-y-3">
        <p className="text-sm text-(--text-primary)">
          Import your full DZKOM product catalog into WooCommerce — including
          selling prices, buying price, variants, specifications and
          descriptions — and push WordPress/WooCommerce orders directly into
          DZKOM Orders with{" "}
          <code className="rounded bg-(--bg-app) px-1 py-0.5 font-mono text-xs">
            externalOrderId
          </code>{" "}
          and{" "}
          <code className="rounded bg-(--bg-app) px-1 py-0.5 font-mono text-xs">
            remark
          </code>{" "}
          intact.
        </p>
        <ul className="list-disc space-y-1 pl-5 text-xs text-(--text-muted)">
          <li>
            Full catalog import: prices, buying price, variants, specs &
            descriptions.
          </li>
          <li>
            Order push-back: WordPress checkouts land in DZKOM as pending
            orders.
          </li>
          <li>
            Server-side only sync — your API key is never rendered in the
            browser.
          </li>
        </ul>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <a
          href={WORDPRESS_Plugin_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md bg-primary px-3.5 text-xs font-medium text-white transition-colors hover:bg-(--primary-hover)"
        >
          <ExternalLink className="size-3.5" />
          Get WordPress Plugin
        </a>
        <button
          type="button"
          onClick={onOpenDocs}
          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-3.5 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
        >
          <Terminal className="size-3.5" />
          View API Documentation
        </button>
      </div>
    </SettingsCard>
  )
}

function ShopCredentialsCard({
  shopSlug,
  baseUrl,
  canUpdate,
}: {
  shopSlug: string
  baseUrl: string
  canUpdate: boolean
}) {
  const apiKeyQuery = useShopApiKeyQuery()
  const generateMutation = useGenerateShopApiKeyMutation()
  const revokeMutation = useRevokeShopApiKeyMutation()
  // Plaintext key lives only in transient local state — never persisted.
  const [revealedApiKey, setRevealedApiKey] = useState<string | null>(null)
  const [notice, setNotice] = useState<Notice>(null)
  const [confirmAction, setConfirmAction] = useState<
    "generate" | "revoke" | null
  >(null)

  const apiKeyConfigured = apiKeyQuery.data?.configured === true
  const apiKeyBusy = generateMutation.isPending || revokeMutation.isPending

  async function handleGenerate() {
    if (!canUpdate) return
    setNotice(null)
    try {
      const generated = await generateMutation.mutateAsync()
      // Keep the one-time plaintext key in component state only.
      setRevealedApiKey(generated.apiKey)
      setNotice({
        variant: "success",
        message: "API key generated. Copy it now — it will not be shown again.",
      })
    } catch (error) {
      setNotice({
        variant: "error",
        message: getErrorMessage(error, "Could not generate API key."),
      })
    }
  }

  async function handleRevoke() {
    if (!canUpdate) return
    setNotice(null)
    try {
      await revokeMutation.mutateAsync()
      setRevealedApiKey(null)
      setNotice({
        variant: "success",
        message:
          "API key revoked. External integrations can no longer use the old key.",
      })
    } catch (error) {
      setNotice({
        variant: "error",
        message: getErrorMessage(error, "Could not revoke API key."),
      })
    }
  }

  return (
    <SettingsCard
      title="Shop API Credentials"
      description="Base URL and API key used by the WordPress plugin or any external app."
    >
      {notice && (
        <InlineNotice
          message={notice.message}
          variant={notice.variant}
          className={`flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-xs ${
            notice.variant === "success"
              ? "border-(--status-delivered-text) bg-(--status-delivered-bg) text-(--status-delivered-text)"
              : "border-(--status-cancelled-text) bg-(--status-cancelled-bg) text-(--status-cancelled-text)"
          }`}
          dismissLabel="Dismiss API key notice"
          onDismiss={() => setNotice(null)}
        />
      )}

      <CopyableField
        label="Base URL"
        value={baseUrl}
        icon={<LinkIcon className="size-3.5" />}
        hint="Paste this Base URL into your WordPress plugin settings."
      />

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold tracking-wider text-(--text-muted) uppercase">
              API key
            </p>
            <p className="mt-0.5 text-xs text-(--text-muted)">
              Used by external systems to fetch products and create orders.
            </p>
          </div>
          {apiKeyConfigured ? (
            <span className="inline-flex items-center rounded-full bg-(--status-delivered-bg) px-2.5 py-1 text-xs font-medium text-(--status-delivered-text)">
              <span className="mr-1.5 size-1.5 rounded-full bg-(--status-delivered-text)" />
              Configured
            </span>
          ) : (
            <span className="inline-flex items-center rounded-full bg-(--bg-app) px-2.5 py-1 text-xs font-medium text-(--text-muted)">
              Not configured
            </span>
          )}
        </div>

        {apiKeyQuery.isLoading ? (
          <LoadingState className="rounded-md border border-(--border-light) bg-(--bg-app) px-3 py-3 text-xs text-(--text-muted)">
            Loading API key status…
          </LoadingState>
        ) : apiKeyQuery.isError ? (
          <ErrorState
            message={`Failed to load API key status: ${getErrorMessage(apiKeyQuery.error, "Unknown error")}`}
            onRetry={() => void apiKeyQuery.refetch()}
            className="rounded-md border border-(--border-light) bg-(--bg-app) p-3 text-xs text-(--status-cancelled-text)"
            buttonClassName="mt-2 rounded border border-(--border-light) bg-(--bg-surface) px-2.5 py-1 text-xs font-medium text-(--text-primary)"
          />
        ) : !apiKeyConfigured ? (
          <div className="flex flex-col gap-3 rounded-md border border-(--border-light) bg-(--bg-app) p-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-medium text-(--text-primary)">
                No API key generated yet.
              </p>
              <p className="mt-0.5 text-xs text-(--text-muted)">
                Generate a key to connect WordPress or another external system.
              </p>
            </div>
            {canUpdate && (
              <button
                type="button"
                onClick={() => void handleGenerate()}
                disabled={apiKeyBusy}
                className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-md bg-primary px-3 text-xs font-medium text-white transition-colors hover:bg-(--primary-hover) disabled:cursor-not-allowed disabled:opacity-50"
              >
                <KeyRound className="size-3.5" />
                {generateMutation.isPending
                  ? "Generating..."
                  : "Generate API Key"}
              </button>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-3 rounded-md border border-(--border-light) bg-(--bg-app) p-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <p className="text-xs font-medium text-(--text-muted)">
                Current key
              </p>
              <p className="mt-1 font-mono text-sm tracking-wide text-(--text-primary) tabular-nums">
                {apiKeyQuery.data?.preview ?? "••••••••"}
              </p>
              <p className="mt-1 text-xs text-(--text-muted)">
                Updated: {formatTimestamp(apiKeyQuery.data?.updatedAt ?? null)}
              </p>
            </div>
            {canUpdate && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmAction("generate")}
                  disabled={apiKeyBusy}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover) disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <RefreshCw className="size-3.5" />
                  Regenerate Key
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmAction("revoke")}
                  disabled={apiKeyBusy}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-(--status-cancelled-bg) bg-(--bg-surface) px-3 text-xs font-medium text-(--status-cancelled-text) transition-colors hover:bg-(--status-cancelled-bg) disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Trash2 className="size-3.5" />
                  Revoke Key
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {revealedApiKey && (
        <div className="space-y-3 rounded-md border border-(--status-pending-text) bg-(--status-pending-bg) p-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-(--text-primary)">
                New API key (shown once)
              </p>
              <p className="mt-0.5 text-xs text-(--text-muted)">
                Copy this key now. For security, it will not be shown again once
                you leave, dismiss, or switch tabs.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setRevealedApiKey(null)}
              className="shrink-0 rounded border border-(--border-light) bg-(--bg-surface) px-2 py-1 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
            >
              Dismiss
            </button>
          </div>
          <CopyableField
            label="API key"
            value={revealedApiKey}
            icon={<KeyRound className="size-3.5" />}
            hint="Store securely"
          />
        </div>
      )}

      <div className="rounded-md border border-(--border-light) bg-(--bg-app) p-3">
        <p className="text-xs font-semibold tracking-wider text-(--text-muted) uppercase">
          Quick endpoint reference
        </p>
        <p className="mt-2 font-mono text-xs text-(--text-primary)">
          api-key: {"<your-api-key>"}
        </p>
        <p className="mt-1 font-mono text-xs text-(--text-muted)">
          or Authorization: Bearer {"<your-api-key>"}
        </p>
        <div className="mt-3 space-y-2 text-xs">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:gap-3">
            <span className="inline-flex w-fit rounded border border-(--border-light) bg-(--bg-surface) px-1.5 py-0.5 font-mono font-medium text-(--text-primary)">
              GET
            </span>
            <div className="min-w-0">
              <p className="font-mono break-all text-(--text-primary)">
                /s/{shopSlug}/api/products
              </p>
              <p className="text-(--text-muted)">
                Fetch active product catalog (alias{" "}
                <span className="font-mono">/api/product</span>)
              </p>
            </div>
          </div>
          <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:gap-3">
            <span className="inline-flex w-fit rounded border border-(--border-light) bg-(--bg-surface) px-1.5 py-0.5 font-mono font-medium text-(--text-primary)">
              POST
            </span>
            <div className="min-w-0">
              <p className="font-mono break-all text-(--text-primary)">
                /s/{shopSlug}/api/orders
              </p>
              <p className="text-(--text-muted)">
                Create orders (alias{" "}
                <span className="font-mono">/api/order</span>,{" "}
                <span className="font-mono">externalOrderId</span> and{" "}
                <span className="font-mono">remark</span> supported)
              </p>
            </div>
          </div>
        </div>
      </div>

      <ConfirmationDialog
        open={confirmAction !== null}
        onCancel={() => {
          if (!apiKeyBusy) setConfirmAction(null)
        }}
        onConfirm={() => {
          const action = confirmAction
          setConfirmAction(null)
          if (action === "generate") void handleGenerate()
          if (action === "revoke") void handleRevoke()
        }}
        isPending={apiKeyBusy}
        variant={confirmAction === "revoke" ? "danger" : "warning"}
        icon={confirmAction === "revoke" ? Trash2 : RefreshCw}
        title={
          confirmAction === "revoke" ? "Revoke API key?" : "Regenerate API key?"
        }
        description={
          confirmAction === "revoke"
            ? "Revoking this key immediately stops the current key from working. Any WordPress plugin or external integration using it will fail until you generate and configure a new key."
            : "Regenerating immediately stops the previous key from working. Any WordPress plugin or external integration using the old key will fail until you update it with the new key."
        }
        confirmLabel={
          confirmAction === "revoke" ? "Revoke key" : "Regenerate key"
        }
      />
    </SettingsCard>
  )
}

function ApiPluginTab({
  shopSlug,
  baseUrl,
  canUpdate,
  onOpenDocs,
}: {
  shopSlug: string | null
  baseUrl: string
  canUpdate: boolean
  onOpenDocs: () => void
}) {
  return (
    <div className="flex flex-col gap-5">
      <PluginCard onOpenDocs={onOpenDocs} />

      {shopSlug !== null ? (
        <ShopCredentialsCard
          shopSlug={shopSlug}
          baseUrl={baseUrl}
          canUpdate={canUpdate}
        />
      ) : (
        <SettingsCard
          title="Shop API Credentials"
          description="Base URL and API key used by the WordPress plugin or any external app."
        >
          <p className="text-sm text-(--text-muted)">
            No shop is linked to this account, so API credentials are
            unavailable.
          </p>
        </SettingsCard>
      )}
    </div>
  )
}

/* ================================================================
   API Documentation tab
   ================================================================ */

const PRODUCTS_RESPONSE_SAMPLE = `{
  "success": true,
  "data": {
    "items": [
      {
        "id": 101,
        "name": "Premium T-Shirt",
        "slug": "premium-t-shirt",
        "sku": "TS-101",
        "badge": "Best Seller",
        "category": "Men",
        "subcategory": "T-Shirts",
        "brandName": "DZKOM",
        "section": "New Arrivals",
        "shortDescription": "Soft cotton premium t-shirt.",
        "description": "Long description with fabric, fit and care details.",
        "currentPrice": 990,
        "regularPrice": 1290,
        "buyingPrice": 640,
        "discountPercent": 23,
        "inStock": true,
        "stockQuantity": 42,
        "enableStockAlert": true,
        "stockAlertQty": 5,
        "productType": "variant",
        "sizeOptions": ["M", "L", "XL"],
        "colorOptions": ["Black", "White"],
        "isFeatured": true,
        "isFreeShipping": false,
        "maxOrderQty": 5,
        "rank": 1,
        "images": [
          "/uploads/products/abc-front.webp",
          "/uploads/products/abc-back.webp"
        ],
        "specifications": [
          { "key": "Material", "value": "100% Cotton" },
          { "key": "Wash Care", "value": "Machine wash cold" }
        ],
        "seo": {
          "metaTitle": "Premium T-Shirt — DZKOM",
          "metaDescription": "Buy the premium cotton t-shirt online.",
          "keywords": "t-shirt, cotton, premium"
        },
        "variants": [
          {
            "id": 1,
            "size": "M",
            "color": "Black",
            "sku": "TS-101-M-BLK",
            "price": 0,
            "stock": 10
          },
          {
            "id": 2,
            "size": "L",
            "color": "White",
            "sku": "TS-101-L-WHT",
            "price": 1090,
            "stock": 8
          }
        ],
        "createdAt": "2026-12-01T09:00:00.000Z",
        "updatedAt": "2026-12-10T12:30:00.000Z"
      }
    ],
    "page": 1,
    "limit": 20,
    "total": 1
  }
}`

const CREATE_ORDER_REQUEST_SAMPLE = `{
  "customerName": "Rahim Uddin",
  "customerPhone": "+8801712345678",
  "customerAddress": "House 10, Road 5, Mirpur, Dhaka",
  "deliveryArea": "Inside Dhaka",
  "deliveryCharge": 80,
  "discount": 0,
  "advance": 0,
  "items": [
    { "productId": 101, "quantity": 2 },
    { "productId": 105, "quantity": 1 }
  ],
  "externalOrderId": "WC-10045",
  "remark": "COD from WordPress checkout",
  "notes": "Call before delivery",
  "source": "woocommerce"
}`

const CREATE_ORDER_RESPONSE_SAMPLE = `{
  "success": true,
  "data": {
    "id": 501,
    "orderNumber": "DZ-20261212-0001",
    "status": "pending",
    "paymentStatus": "unpaid",
    "subtotal": 2970,
    "deliveryCharge": 80,
    "discount": 0,
    "advance": 0,
    "total": 3050,
    "deliveryArea": "Inside Dhaka",
    "source": "woocommerce",
    "externalOrderId": "WC-10045",
    "remark": "COD from WordPress checkout",
    "createdAt": "2026-12-12T10:30:00.000Z",
    "items": [
      {
        "productId": 101,
        "quantity": 2,
        "unitPrice": 990,
        "lineTotal": 1980
      },
      {
        "productId": 105,
        "quantity": 1,
        "unitPrice": 990,
        "lineTotal": 990
      }
    ]
  }
}`

const ERROR_401_SAMPLE = `{ "success": false, "message": "Unauthorized" }`

const ERROR_403_SAMPLE = `{ "success": false, "message": "Forbidden" }`

const ERROR_422_SAMPLE = `{
  "success": false,
  "message": "Validation failed",
  "errors": {
    "customerPhone": "Enter a valid BD mobile number (01XXXXXXXXX)"
  }
}`

const ERROR_429_SAMPLE = `{ "success": false, "message": "Too many requests. Please try again later." }`

const PRODUCTS_QUERY_PARAMS: readonly ParamRow[] = [
  {
    name: "q",
    type: "string",
    description: "Search product name, SKU or slug. Trimmed, max 100 chars.",
  },
  {
    name: "page",
    type: "number",
    description: "Page number. Integer, min 1, default 1.",
  },
  {
    name: "limit",
    type: "number",
    description: "Page size. Integer, min 1, max 200, default 50.",
  },
]

const CREATE_ORDER_FIELDS: readonly ParamRow[] = [
  {
    name: "customerName",
    type: "string",
    description: "Required. Trimmed, 1–120 characters.",
  },
  {
    name: "customerPhone",
    type: "string",
    description:
      "Required. BD mobile: 01XXXXXXXXX, 8801XXXXXXXXX or +8801XXXXXXXXX.",
  },
  {
    name: "customerAddress",
    type: "string",
    description: "Required. Trimmed, 3–500 characters.",
  },
  {
    name: "deliveryArea",
    type: "string",
    description:
      "Optional. Inside Dhaka | Sub-Dhaka | Outside Dhaka. Defaults to Inside Dhaka.",
  },
  {
    name: "deliveryCharge",
    type: "number",
    description:
      "Optional. Integer 0–100000. Omit to let DZKOM calculate from shop settings.",
  },
  {
    name: "discount",
    type: "number",
    description: "Optional. Integer 0–10000000, default 0.",
  },
  {
    name: "advance",
    type: "number",
    description: "Optional. Integer 0–10000000, default 0.",
  },
  {
    name: "items",
    type: "array",
    description:
      "Required. 1–50 items, each with productId (positive integer) and quantity (1–1000).",
  },
  {
    name: "externalOrderId",
    type: "string | null",
    description:
      "Optional. Trimmed, max 100 chars. Blank becomes null. Not unique — duplicates allowed.",
  },
  {
    name: "remark",
    type: "string | null",
    description:
      "Optional. Trimmed, max 255 chars. Stored as externalRemark and returned as remark.",
  },
  {
    name: "notes",
    type: "string | null",
    description: "Optional. Trimmed, max 500 chars. Stored as order notes.",
  },
  {
    name: "source",
    type: "string",
    description:
      "Optional. wordpress | woocommerce | website | api. Defaults to wordpress.",
  },
]

function phpGetProductsSnippet(baseUrl: string): string {
  return `<?php
// Fetch DZKOM products from your server-side WordPress plugin/theme.
$base_url = '${baseUrl}';
$api_key  = '<YOUR_API_KEY>';

$url = add_query_arg([
    'page'  => 1,
    'limit' => 50,
    'q'     => '',
], trailingslashit($base_url) . 'api/products');

$response = wp_remote_get($url, [
    'timeout' => 20,
    'headers' => [
        'Accept'  => 'application/json',
        'api-key' => $api_key,
    ],
]);

if (is_wp_error($response)) {
    return $response;
}

$status = wp_remote_retrieve_response_code($response);
$body   = json_decode(wp_remote_retrieve_body($response), true);

if ($status !== 200 || empty($body['success'])) {
    return new WP_Error('dzkom_products', 'Failed to fetch DZKOM products', $body);
}

return $body['data']['items'];`
}

function phpCreateOrderSnippet(baseUrl: string): string {
  return `<?php
// Push a WordPress/WooCommerce order into DZKOM.
$base_url = '${baseUrl}';
$api_key  = '<YOUR_API_KEY>';

$payload = [
    'customerName'    => 'Rahim Uddin',
    'customerPhone'   => '01712345678', // also accepts 8801... / +8801...
    'customerAddress' => 'House 10, Road 5, Mirpur, Dhaka',
    'deliveryArea'    => 'Inside Dhaka',
    'items'           => [
        ['productId' => 101, 'quantity' => 2],
    ],
    'externalOrderId' => 'WC-10045',   // optional, not unique
    'remark'          => 'COD order',  // optional
    'source'          => 'woocommerce', // wordpress|woocommerce|website|api
];

$response = wp_remote_post(trailingslashit($base_url) . 'api/orders', [
    'timeout' => 20,
    'headers' => [
        'Accept'       => 'application/json',
        'Content-Type' => 'application/json',
        'api-key'      => $api_key,
    ],
    'body' => wp_json_encode($payload),
]);

if (is_wp_error($response)) {
    return $response;
}

$status = wp_remote_retrieve_response_code($response);
$body   = json_decode(wp_remote_retrieve_body($response), true);

if ($status !== 201 || empty($body['success'])) {
    return new WP_Error('dzkom_order', 'Failed to create DZKOM order', $body);
}

return $body['data'];`
}

function ApiDocumentationTab({
  baseUrl,
  onBackToApi,
}: {
  baseUrl: string
  onBackToApi: () => void
}) {
  return (
    <div className="flex flex-col gap-5">
      <SettingsCard
        title="Base URL & Authentication"
        description="Every request is shop-scoped and authenticated with your shop API key."
      >
        <CopyableField
          label="Base URL"
          value={baseUrl}
          icon={<LinkIcon className="size-3.5" />}
          hint="Use this exact origin and shop path"
        />
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <CopyCodeBlock
            label="Option A — api-key header"
            code={"api-key: <your-api-key>"}
          />
          <CopyCodeBlock
            label="Option B — Bearer header"
            code={"Authorization: Bearer <your-api-key>"}
          />
        </div>
        <div className="flex items-start gap-2 rounded-md border border-(--status-pending-text) bg-(--status-pending-bg) p-3 text-xs text-(--text-primary)">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-(--status-pending-text)" />
          <p>
            Keep the <span className="font-mono">api-key</span> and every{" "}
            <span className="font-mono">buyingPrice</span> server-side only.
            Never place them in public frontend JavaScript, theme templates, or
            public HTML — anyone with them can read your cost data or act as
            your shop.
          </p>
        </div>
      </SettingsCard>

      <SettingsCard
        title="Get Products"
        description="Fetch the active, non-blocked product catalog for this shop."
      >
        <CopyCodeBlock
          label="GET request"
          code={`GET ${baseUrl}/api/products`}
        />
        <ParamsTable title="Query parameters" rows={PRODUCTS_QUERY_PARAMS} />
        <div>
          <p className="mb-1.5 text-xs font-semibold tracking-wider text-(--text-muted) uppercase">
            Response (200)
          </p>
          <CopyCodeBlock
            label="application/json"
            code={PRODUCTS_RESPONSE_SAMPLE}
          />
        </div>
        <div>
          <p className={CARD_TITLE_CLASS}>Key notes</p>
          <ul className="mt-1.5 list-disc space-y-1 pl-5 text-xs text-(--text-muted)">
            <li>
              <span className="font-mono">variants[].price === 0</span> means
              inherit the parent <span className="font-mono">currentPrice</span>
              ; only non-zero variant prices are overrides.
            </li>
            <li>
              <span className="font-mono">images</span> are relative paths such
              as <span className="font-mono">/uploads/products/abc.webp</span>.
              Prepend the Base URL origin when importing; absolute{" "}
              <span className="font-mono">https://</span> URLs are returned
              as-is.
            </li>
            <li>
              <span className="font-mono">specifications</span> and{" "}
              <span className="font-mono">seo</span> may be null when not
              configured. The <span className="font-mono">variants</span> array
              is empty for <span className="font-mono">single</span> products.
            </li>
            <li>
              Only <span className="font-mono">isActive=true</span> and{" "}
              <span className="font-mono">isBlocked=false</span> products are
              returned. Internal flags are never exposed.
            </li>
            <li>
              Prices are integer taka (BDT) — no float or decimal conversion is
              needed.
            </li>
          </ul>
        </div>
      </SettingsCard>

      <SettingsCard
        title="Create Order"
        description="Create a DZKOM order from WordPress, WooCommerce, or any external checkout."
      >
        <CopyCodeBlock
          label="POST request"
          code={`POST ${baseUrl}/api/orders`}
        />
        <div>
          <p className="mb-1.5 text-xs font-semibold tracking-wider text-(--text-muted) uppercase">
            Request body
          </p>
          <CopyCodeBlock
            label="application/json"
            code={CREATE_ORDER_REQUEST_SAMPLE}
          />
        </div>
        <ParamsTable title="Request fields" rows={CREATE_ORDER_FIELDS} />
        <div className="space-y-2 rounded-md border border-(--border-light) bg-(--bg-app) p-3 text-xs text-(--text-primary)">
          <p>
            <span className="font-semibold">BD phone format:</span> send{" "}
            <span className="font-mono">01XXXXXXXXX</span>,{" "}
            <span className="font-mono">8801XXXXXXXXX</span>, or{" "}
            <span className="font-mono">+8801XXXXXXXXX</span> without spaces or
            hyphens. It is normalized to <span className="font-mono">01…</span>.
          </p>
          <p>
            <span className="font-semibold">externalOrderId &amp; remark:</span>{" "}
            <span className="font-mono">externalOrderId</span> is not unique by
            design, so the same external order can be sent again.{" "}
            <span className="font-mono">remark</span> is stored as{" "}
            <span className="font-mono">externalRemark</span> and returned as{" "}
            <span className="font-mono">remark</span>.
          </p>
          <p>
            <span className="font-semibold">Server-authoritative pricing:</span>{" "}
            prices come from DZKOM, so you never send item prices. Stock is
            reserved atomically and insufficient stock returns{" "}
            <span className="font-mono">422</span>.
          </p>
        </div>
        <div>
          <p className="mb-1.5 text-xs font-semibold tracking-wider text-(--text-muted) uppercase">
            Response (201)
          </p>
          <CopyCodeBlock
            label="application/json"
            code={CREATE_ORDER_RESPONSE_SAMPLE}
          />
        </div>
        <div>
          <p className="mb-1.5 text-xs font-semibold tracking-wider text-(--text-muted) uppercase">
            Error responses
          </p>
          <div className="space-y-3">
            <CopyCodeBlock label="401 Unauthorized" code={ERROR_401_SAMPLE} />
            <CopyCodeBlock
              label="403 Forbidden — shopId does not match the key's shop"
              code={ERROR_403_SAMPLE}
            />
            <CopyCodeBlock
              label="422 Validation or business rule error"
              code={ERROR_422_SAMPLE}
            />
            <CopyCodeBlock label="429 Rate limited" code={ERROR_429_SAMPLE} />
          </div>
        </div>
      </SettingsCard>

      <SettingsCard
        title="WordPress PHP Examples"
        description="Ready-to-copy server-side snippets, pre-filled with this shop's Base URL."
      >
        <CopyCodeBlock
          label="wp_remote_get — fetch products"
          code={phpGetProductsSnippet(baseUrl)}
        />
        <CopyCodeBlock
          label="wp_remote_post — create order"
          code={phpCreateOrderSnippet(baseUrl)}
        />
        <div className="flex items-start gap-2 rounded-md border border-(--status-pending-text) bg-(--status-pending-bg) p-3 text-xs text-(--text-primary)">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-(--status-pending-text)" />
          <p>
            Run these snippets in plugin or theme backend code only. Never
            expose the API key in frontend JavaScript, browser storage, or
            public theme templates.
          </p>
        </div>
      </SettingsCard>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-(--border-light) bg-(--bg-surface) px-5 py-4">
        <div>
          <p className="text-sm font-semibold text-(--text-primary)">
            Need to generate or rotate your key?
          </p>
          <p className={MUTED_TEXT_CLASS}>
            Manage your shop API credentials in the API &amp; Plugin tab.
          </p>
        </div>
        <button
          type="button"
          onClick={onBackToApi}
          className="inline-flex h-9 items-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-3.5 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
        >
          <ArrowLeft className="size-3.5" />
          Back to API &amp; Plugin
        </button>
      </div>
    </div>
  )
}

/* ================================================================
   Page shell
   ================================================================ */

export default function PluginPage() {
  const { state } = useAuth()
  const user = state.status === "authenticated" ? state.user : null
  const shopSlug = user?.shop?.slug?.trim() || null
  const canUpdate = can(user, "settings", "update")
  const baseUrl =
    shopSlug !== null
      ? `${window.location.origin}/s/${encodeURIComponent(shopSlug)}`
      : `${window.location.origin}/s/<shop-slug>`

  const [searchParams, setSearchParams] = useSearchParams()
  const activeTab: TabKey = searchParams.get("tab") === "docs" ? "docs" : "api"

  function selectTab(tab: TabKey) {
    const next = new URLSearchParams(searchParams)
    next.set("tab", tab)
    setSearchParams(next, { replace: true })
  }

  return (
    <div className="flex flex-col gap-5 bg-(--bg-app) p-4 sm:p-6">
      <header>
        <div className="flex items-center gap-2 text-xs text-(--text-muted)">
          <span>Configuration</span>
          <span>›</span>
          <span>Plugins</span>
        </div>
        <h1 className="mt-2 text-xl font-bold text-(--text-primary)">
          Plugins &amp; API
        </h1>
        <p className="mt-0.5 text-sm text-(--text-muted)">
          Connect WordPress, WooCommerce, or external apps to your shop catalog
          and orders.
        </p>
      </header>

      <nav
        aria-label="Plugin sections"
        className="-mx-4 overflow-x-auto border-b border-(--border-light) px-4 sm:-mx-6 sm:px-6"
      >
        <div className="flex min-w-max gap-0">
          {TABS.map(({ id, label, icon: Icon }) => {
            const isActive = id === activeTab
            return (
              <button
                key={id}
                type="button"
                onClick={() => selectTab(id)}
                aria-current={isActive ? "page" : undefined}
                className={`relative flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium whitespace-nowrap transition-colors ${
                  isActive
                    ? "border-primary text-primary"
                    : "border-transparent text-(--text-muted) hover:text-(--text-primary)"
                }`}
              >
                <Icon className="size-4" />
                {label}
              </button>
            )
          })}
        </div>
      </nav>

      {activeTab === "api" ? (
        <ApiPluginTab
          shopSlug={shopSlug}
          baseUrl={baseUrl}
          canUpdate={canUpdate}
          onOpenDocs={() => selectTab("docs")}
        />
      ) : (
        <ApiDocumentationTab
          baseUrl={baseUrl}
          onBackToApi={() => selectTab("api")}
        />
      )}
    </div>
  )
}
