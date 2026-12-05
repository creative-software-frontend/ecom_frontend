import { useCallback, useEffect, useRef } from "react"
import { Link, useParams } from "react-router"
import { ArrowLeft } from "lucide-react"
import NotFound from "@/pages/NotFound"
import { getStorefrontPage, StorefrontApiError } from "@/lib/storefrontApi"
import {
  StorefrontError,
  StorefrontLoading,
  StorefrontShell,
  useStorefrontResource,
} from "./ShopStorefrontPage"

/**
 * CMS content is authored by shop admins but is still untrusted HTML.
 * Prefer the native Sanitizer API where available; otherwise parse into an
 * inert document, strip unsafe elements/attributes/URLs, and move the
 * resulting nodes into the page (never re-parse via innerHTML).
 */
const ALLOWED_ELEMENTS = [
  "p", "br", "hr", "b", "strong", "i", "em", "u", "s", "small",
  "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li",
  "blockquote", "code", "pre", "div", "span", "a", "img",
  "table", "thead", "tbody", "tfoot", "tr", "th", "td",
]
const ALLOWED_ATTRIBUTES = ["href", "src", "alt", "title", "class"]
const DROP_ELEMENTS = new Set([
  "SCRIPT", "STYLE", "IFRAME", "OBJECT", "EMBED", "LINK", "META",
  "SVG", "MATH", "FORM", "INPUT", "TEXTAREA", "BUTTON", "SELECT",
  "OPTION", "VIDEO", "AUDIO", "SOURCE", "TRACK", "BASE", "NOSCRIPT",
])
const ALLOWED_ELEMENT_SET = new Set(ALLOWED_ELEMENTS.map((tag) => tag.toUpperCase()))
const SAFE_URL = /^(https?:\/\/|\/(?!\/))/i

type SanitizerConfig = {
  elements: string[]
  attributes: string[]
}

type SanitizableElement = HTMLElement & {
  setHTML?: (
    input: string,
    options?: { sanitizer?: SanitizerConfig }
  ) => void
}

function cleanElement(parent: Element): void {
  for (const child of Array.from(parent.children)) {
    if (DROP_ELEMENTS.has(child.tagName)) {
      child.remove()
      continue
    }
    if (!ALLOWED_ELEMENT_SET.has(child.tagName)) {
      const children = Array.from(child.childNodes)
      child.replaceWith(...children)
      for (const node of children) {
        if (node instanceof Element) cleanElement(node)
      }
      continue
    }

    cleanElement(child)
    for (const attribute of Array.from(child.attributes)) {
      const name = attribute.name.toLowerCase()
      const isUrl = name === "href" || name === "src"
      if (
        name.startsWith("on") ||
        !ALLOWED_ATTRIBUTES.includes(name) ||
        (isUrl && !SAFE_URL.test(attribute.value.trim()))
      ) {
        child.removeAttribute(attribute.name)
      }
    }
    if (child.tagName === "A") {
      child.setAttribute("rel", "noopener noreferrer")
    }
  }
}

function fallbackSanitize(html: string): Node[] {
  const document = new DOMParser().parseFromString(html, "text/html")
  cleanElement(document.body)
  return Array.from(document.body.childNodes).map((node) =>
    document.importNode(node, true)
  )
}

function SafeCmsHtml({ html }: { html: string | null }) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const node = ref.current
    if (!node) return
    node.replaceChildren()
    if (!html?.trim()) return

    const sanitizable = node as SanitizableElement
    if (typeof sanitizable.setHTML === "function") {
      sanitizable.setHTML(html, {
        sanitizer: {
          elements: ALLOWED_ELEMENTS,
          attributes: ALLOWED_ATTRIBUTES,
        },
      })
      return
    }
    node.replaceChildren(...fallbackSanitize(html))
  }, [html])

  return (
    <div
      ref={ref}
      className="mt-8 leading-relaxed break-words [&_a]:text-(--sf-primary) [&_a]:underline [&_blockquote]:border-l-4 [&_blockquote]:border-(--sf-primary)/30 [&_blockquote]:pl-4 [&_h1]:mt-8 [&_h1]:mb-3 [&_h1]:text-2xl [&_h1]:font-black [&_h2]:mt-8 [&_h2]:mb-3 [&_h2]:text-xl [&_h2]:font-black [&_h3]:mt-6 [&_h3]:mb-2 [&_h3]:text-lg [&_h3]:font-bold [&_img]:max-w-full [&_img]:rounded-lg [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:my-3 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-border [&_td]:p-2 [&_th]:border [&_th]:border-border [&_th]:p-2 [&_ul]:list-disc [&_ul]:pl-6"
    />
  )
}

const ShopCmsPage = () => {
  const { shopId, pageSlug } = useParams<{
    shopId: string
    pageSlug: string
  }>()
  const numericShopId =
    shopId && /^[1-9]\d*$/.test(shopId) ? Number(shopId) : null
  const load = useCallback(
    (signal: AbortSignal) =>
      numericShopId === null
        ? Promise.reject(new StorefrontApiError(404, "Store not found"))
        : getStorefrontPage(numericShopId, pageSlug ?? "", signal),
    [numericShopId, pageSlug]
  )
  const { state, retry } = useStorefrontResource(load)

  if (numericShopId === null || !pageSlug || state.status === "notFound") {
    return <NotFound />
  }
  if (state.status === "loading") {
    return (
      <div className="min-h-screen bg-background">
        <StorefrontLoading />
      </div>
    )
  }
  if (state.status === "error") {
    return (
      <div className="min-h-screen bg-background">
        <StorefrontError message={state.message} retry={retry} />
      </div>
    )
  }

  const { page, shop } = state.data
  return (
    <StorefrontShell data={state.data}>
      <article className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <Link
          to={`/s/${shop.id}`}
          className="inline-flex min-h-10 items-center gap-2 rounded text-sm font-semibold text-(--sf-primary) hover:underline"
        >
          <ArrowLeft className="size-4" /> দোকানে ফিরে যান
        </Link>
        <h1 className="mt-6 text-3xl font-black sm:text-4xl">{page.title}</h1>
        <SafeCmsHtml html={page.contentHtml} />
      </article>
    </StorefrontShell>
  )
}

export default ShopCmsPage
