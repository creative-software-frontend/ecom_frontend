import { useMemo, useState } from "react"
import { Link, useNavigate, useParams } from "react-router"
import { ArrowLeft } from "lucide-react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useAuth } from "../../auth/AuthProvider"
import { can } from "../../lib/permissions"
import { getErrorMessage } from "../../lib/errors"
import { landingPagesApi, landingPageQueryKeys } from "../../api/landingPagesApi"
import { LandingPageForm } from "../../components/shop-admin/LandingPageForm"
import { LoadingState } from "../../components/common/LoadingState"
import { ErrorState } from "../../components/common/ErrorState"
import {
  DEFAULT_LANDING_PAGE_CONFIG,
  normalizeLandingPageConfig,
  type LandingPageFormValues,
} from "../../schemas/landingPageSchema"

export default function LandingPageEditPage() {
  const { id } = useParams<{ id: string }>()
  const landingId = id && /^[1-9]\d*$/.test(id) ? Number(id) : null
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { state } = useAuth()
  const user = state.status === "authenticated" ? state.user : null
  const shopId = user?.shopId ?? null
  const canUpdate = can(user, "pages", "update")
  const [submitError, setSubmitError] = useState<string | null>(null)

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: landingPageQueryKeys.detail(landingId ?? "invalid"),
    queryFn: ({ signal }) => landingPagesApi.get(landingId as number, signal),
    enabled: landingId !== null && canUpdate,
  })

  const mutation = useMutation({
    mutationFn: (values: LandingPageFormValues) =>
      landingPagesApi.update(landingId as number, values),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: landingPageQueryKeys.lists() })
      if (landingId) {
        await queryClient.invalidateQueries({ queryKey: landingPageQueryKeys.detail(landingId) })
      }
      navigate("/shop/landing-pages")
    },
  })

  const initialValues = useMemo<LandingPageFormValues | null>(() => {
    if (!data) return null
    return {
      title: data.title,
      template: data.template,
      status: data.status,
      isPrimary: data.isPrimary,
      productId: data.productId ?? null,
      config: normalizeLandingPageConfig(data.config ?? DEFAULT_LANDING_PAGE_CONFIG),
    }
  }, [data])

  if (!canUpdate) {
    return (
      <div className="rounded-md border border-(--border-light) bg-(--bg-surface) px-4 py-6">
        <p className="text-sm text-(--text-muted)">You do not have permission to edit landing pages.</p>
      </div>
    )
  }

  if (landingId === null) {
    return (
      <div className="space-y-4">
        <Link to="/shop/landing-pages" className="inline-flex items-center gap-1.5 text-sm text-(--text-muted) hover:text-(--text-primary)">
          <ArrowLeft className="size-4" />
          Back to Landing Pages
        </Link>
        <div className="rounded-md border border-(--border-light) bg-(--bg-surface) px-4 py-6">
          <p className="text-sm text-(--status-cancelled-text)">Invalid landing page ID.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div>
        <Link
          to="/shop/landing-pages"
          className="inline-flex items-center gap-1.5 text-sm text-(--text-muted) hover:text-(--text-primary)"
        >
          <ArrowLeft className="size-4" />
          Back to Landing Pages
        </Link>
        <h1 className="mt-2 text-xl font-bold text-(--text-primary)">Edit Landing Page</h1>
        <p className="mt-1 text-sm text-(--text-muted)">
          Update content, product binding, and publish status.
        </p>
      </div>

      {isLoading ? (
        <div className="rounded-md border border-(--border-light) bg-(--bg-surface)">
          <LoadingState className="px-4 py-10 text-sm text-(--text-muted)">
            Loading landing page...
          </LoadingState>
        </div>
      ) : isError ? (
        <div className="rounded-md border border-(--border-light) bg-(--bg-surface)">
          <ErrorState
            className="px-4 py-10"
            message={getErrorMessage(error, "Failed to load landing page.")}
            messageClassName="text-sm text-(--status-cancelled-text)"
            buttonClassName="mt-3 inline-flex h-8 items-center rounded-md border border-(--border-light) px-3 text-xs font-medium text-(--text-primary)"
            onRetry={() => void refetch()}
          />
        </div>
      ) : initialValues ? (
        <LandingPageForm
          mode="edit"
          initialValues={initialValues}
          landingId={landingId}
          shopId={shopId}
          isSubmitting={mutation.isPending}
          submitError={submitError}
          onDismissSubmitError={() => setSubmitError(null)}
          onSubmit={async (values) => {
            setSubmitError(null)
            try {
              await mutation.mutateAsync(values)
            } catch (err) {
              setSubmitError(getErrorMessage(err, "Failed to update landing page."))
              throw err
            }
          }}
        />
      ) : null}
    </div>
  )
}
