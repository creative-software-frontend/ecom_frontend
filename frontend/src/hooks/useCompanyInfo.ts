import { useEffect, useState, useSyncExternalStore } from "react"
import {
  DEFAULT_COMPANY_INFO,
  fetchPublicCompanyInfo,
  getCompanyInfoSnapshot,
  getCompanyInfoVersion,
  hasCompanyInfoLoaded,
  invalidateCompanyInfo,
  subscribeCompanyInfo,
  type CompanyInfo,
} from "@/lib/companyInfo"

type UseCompanyInfoResult = {
  data: CompanyInfo
  isLoading: boolean
  error: Error | null
  refetch: () => void
}

/**
 * Shared platform company info.
 *
 * Uses a module-level cache instead of React Query so it works identically
 * on public routes (no QueryClientProvider) and inside the admin shell.
 * `refetch()` (or `invalidateCompanyInfo()` after a save) notifies every
 * mounted consumer and triggers a single deduplicated request.
 */
export function useCompanyInfo(): UseCompanyInfoResult {
  const data = useSyncExternalStore(
    subscribeCompanyInfo,
    getCompanyInfoSnapshot,
    getCompanyInfoSnapshot
  )
  const version = useSyncExternalStore(
    subscribeCompanyInfo,
    getCompanyInfoVersion,
    getCompanyInfoVersion
  )
  const [isLoading, setIsLoading] = useState(!hasCompanyInfoLoaded())
  const [error, setError] = useState<Error | null>(null)

  useEffect(() => {
    // Already cached from an earlier mount — avoid a redundant request.
    if (version === 0 && hasCompanyInfoLoaded()) return

    let active = true

    fetchPublicCompanyInfo()
      .then(() => {
        if (!active) return
        setError(null)
        setIsLoading(false)
      })
      .catch((reason: unknown) => {
        if (!active) return
        setError(
          reason instanceof Error
            ? reason
            : new Error("Could not load company information")
        )
        setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [version])

  return {
    data: data.companyName ? data : DEFAULT_COMPANY_INFO,
    isLoading,
    error,
    refetch: () => {
      setIsLoading(!hasCompanyInfoLoaded())
      invalidateCompanyInfo()
    },
  }
}
