import { useState } from "react"
import { Link, useNavigate } from "react-router"
import { ArrowLeft } from "lucide-react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useAuth } from "../../auth/AuthProvider"
import { can } from "../../lib/permissions"
import { getErrorMessage } from "../../lib/errors"
import {
  landingPagesApi,
  landingPageQueryKeys,
} from "../../api/landingPagesApi"
import { LandingPageForm } from "../../components/shop-admin/LandingPageForm"
import {
  DEFAULT_LANDING_PAGE_CONFIG,
  type LandingPageFormValues,
} from "../../schemas/landingPageSchema"
import { resolveLandingSections } from "../../types/landingPages"

const initialValues: LandingPageFormValues = {
  title: "",
  template: "classic-cod",
  status: "draft",
  isPrimary: false,
  productId: null,
  slug: null,
  productIds: [],
  seo: { metaTitle: "", metaDescription: "", ogImageUrl: null },
  config: {
    ...DEFAULT_LANDING_PAGE_CONFIG,
    sections: resolveLandingSections(DEFAULT_LANDING_PAGE_CONFIG),
  },
}

export default function LandingPageCreatePage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { state } = useAuth()
  const user = state.status === "authenticated" ? state.user : null
  const shopId = user?.shopId ?? null
  const canCreate = can(user, "pages", "create")
  const [submitError, setSubmitError] = useState<string | null>(null)

  const mutation = useMutation({
    mutationFn: (values: LandingPageFormValues) =>
      landingPagesApi.create(values),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: landingPageQueryKeys.lists(),
      })
      navigate("/shop/landing-pages")
    },
  })

  if (!canCreate) {
    return (
      <div className="rounded-md border border-(--border-light) bg-(--bg-surface) px-4 py-6">
        <p className="text-sm text-(--text-muted)">
          You do not have permission to create landing pages.
        </p>
      </div>
    )
  }

  return (
    <div className="min-w-0 space-y-3 p-4 md:p-5">
      <div>
        <Link
          to="/shop/landing-pages"
          className="inline-flex items-center gap-1.5 text-sm text-(--text-muted) hover:text-(--text-primary)"
        >
          <ArrowLeft className="size-4" />
          Back to Landing Pages
        </Link>
        <h1 className="mt-2 text-xl font-bold text-(--text-primary)">
          Create Landing Page
        </h1>
        <p className="mt-1 text-sm text-(--text-muted)">
          Build a standalone, conversion-focused page with your choice of products.
        </p>
      </div>

      <LandingPageForm
        mode="create"
        initialValues={initialValues}
        shopId={shopId}
        shopSlug={user?.shop?.slug ?? null}
        isSubmitting={mutation.isPending}
        submitError={submitError}
        onDismissSubmitError={() => setSubmitError(null)}
        onSubmit={async (values) => {
          setSubmitError(null)
          try {
            await mutation.mutateAsync(values)
          } catch (error) {
            setSubmitError(
              getErrorMessage(error, "Failed to create landing page.")
            )
            throw error
          }
        }}
      />
    </div>
  )
}
