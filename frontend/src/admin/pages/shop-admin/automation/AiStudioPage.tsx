import { useMemo, useState } from "react"
import { useSearchParams } from "react-router"
import { FlaskConical, Lock } from "lucide-react"
import { useAuth } from "../../../auth/AuthProvider"
import { getErrorMessage } from "../../../lib/errors"
import { can } from "../../../lib/permissions"
import {
  getAiContentKey,
  type AiAngle,
  type AiGeneratedDraft,
  type AiIdeaBatch,
  type AiIdeaCard,
  type AiLanguage,
  type AiLibraryFilter,
  type AiStudioTab,
  type AiTone,
  type AiUpdateSettingsInput,
  type AiWriteMode,
} from "../../../types/aiStudio"
import {
  useAiAdDoctorQuery,
  useAiIdeasQuery,
  useAiLibraryQuery,
  useAiStudioProductsQuery,
  useAiStudioSettingsQuery,
  useCreateAiLibraryItemMutation,
  useDeleteAiLibraryItemMutation,
  useDismissAiIdeaMutation,
  useGenerateAiContentMutation,
  useRestoreAiIdeasMutation,
  useUpdateAiStudioSettingsMutation,
} from "../../../hooks/useAiStudioQuery"
import { TodayTab } from "./ai-studio/TodayTab"
import { WriteTab } from "./ai-studio/WriteTab"
import { LibraryTab } from "./ai-studio/LibraryTab"
import { CreativeKitTab } from "./ai-studio/CreativeKitTab"
import { AdDoctorTab } from "./ai-studio/AdDoctorTab"
import { SettingsTab } from "./ai-studio/SettingsTab"

const TABS: { key: AiStudioTab; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "write", label: "Write" },
  { key: "creative-kit", label: "Creative Kit" },
  { key: "ad-doctor", label: "Ad Doctor" },
  { key: "library", label: "Library" },
  { key: "settings", label: "Settings" },
]

function isTab(value: string | null): value is AiStudioTab {
  return TABS.some((tab) => tab.key === value)
}

function defaultAngleForMode(mode: AiWriteMode): AiAngle {
  if (mode === "video_script") return "story"
  if (mode === "hooks") return "urgency"
  return "offer"
}

export default function AiStudioPage() {
  const { state } = useAuth()
  const user = state.status === "authenticated" ? state.user : null
  const canRead = can(user, "marketing", "read")
  const canCreate = can(user, "marketing", "create")
  const canUpdate = can(user, "marketing", "update")
  const canDelete = can(user, "marketing", "delete")

  const [searchParams, setSearchParams] = useSearchParams()
  const tabParam = searchParams.get("tab")
  const activeTab: AiStudioTab = isTab(tabParam) ? tabParam : "today"

  const [ideaBatch, setIdeaBatch] = useState<AiIdeaBatch>("a")
  const [ideasActionError, setIdeasActionError] = useState<string | null>(null)

  const [writeMode, setWriteMode] = useState<AiWriteMode>("ad_copy")
  const [writeProductId, setWriteProductId] = useState<number | null>(null)
  const [writeTopic, setWriteTopic] = useState("")
  const [writeAngle, setWriteAngle] = useState<AiAngle>("offer")
  const [writeLanguageOverride, setWriteLanguageOverride] = useState<AiLanguage | null>(null)
  const [writeToneOverride, setWriteToneOverride] = useState<AiTone | null>(null)
  const [writeCount, setWriteCount] = useState<1 | 3 | 5>(3)
  const [writeResults, setWriteResults] = useState<AiGeneratedDraft[]>([])
  const [savingKey, setSavingKey] = useState<string | null>(null)
  const [generateError, setGenerateError] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)

  const [libraryFilter, setLibraryFilter] = useState<AiLibraryFilter>("all")
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const [selectedCreativeProductId, setSelectedCreativeProductId] = useState<number | null>(null)
  const [showAdDoctorSample, setShowAdDoctorSample] = useState(false)
  const [settingsSaveError, setSettingsSaveError] = useState<string | null>(null)
  const [settingsSaveSuccess, setSettingsSaveSuccess] = useState(false)

  const productsQuery = useAiStudioProductsQuery(canRead)
  const ideasQuery = useAiIdeasQuery(ideaBatch, canRead)
  const settingsQuery = useAiStudioSettingsQuery(canRead)
  const libraryQuery = useAiLibraryQuery(libraryFilter, canRead && activeTab === "library")
  const allLibraryQuery = useAiLibraryQuery("all", canRead)
  const adDoctorQuery = useAiAdDoctorQuery(canRead && activeTab === "ad-doctor")

  const dismissIdeaMutation = useDismissAiIdeaMutation()
  const restoreIdeasMutation = useRestoreAiIdeasMutation()
  const generateMutation = useGenerateAiContentMutation()
  const createLibraryMutation = useCreateAiLibraryItemMutation()
  const deleteLibraryMutation = useDeleteAiLibraryItemMutation()
  const updateSettingsMutation = useUpdateAiStudioSettingsMutation()

  const writeLanguage =
    writeLanguageOverride ?? settingsQuery.data?.defaultLanguage ?? "bangla_english"
  const writeTone = writeToneOverride ?? settingsQuery.data?.defaultTone ?? "friendly"
  const usedToday = settingsQuery.data?.usedToday ?? 0
  const dailyLimit = settingsQuery.data?.dailyLimit ?? 40
  const aiConnected = settingsQuery.data?.aiConnected ?? false
  const shopName = user?.shop?.name ?? ""

  const savedKeys = useMemo(
    () => new Set((allLibraryQuery.data?.items ?? []).map(getAiContentKey)),
    [allLibraryQuery.data?.items]
  )

  const setTab = (tab: AiStudioTab) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      next.set("tab", tab)
      return next
    })
  }

  const openWriteWithIdea = (idea: AiIdeaCard, mode: AiWriteMode) => {
    setWriteMode(mode)
    setWriteProductId(idea.productId)
    setWriteAngle(defaultAngleForMode(mode))
    setTab("write")
  }

  const handleRefreshIdeas = () => {
    setIdeasActionError(null)
    setIdeaBatch((current) => (current === "a" ? "b" : "a"))
  }

  const handleDismissIdea = (ideaKey: string) => {
    setIdeasActionError(null)
    dismissIdeaMutation.mutate(ideaKey, {
      onError: (error) =>
        setIdeasActionError(getErrorMessage(error, "Could not dismiss this idea.")),
    })
  }

  const handleRestoreDismissed = () => {
    setIdeasActionError(null)
    restoreIdeasMutation.mutate(undefined, {
      onError: (error) =>
        setIdeasActionError(getErrorMessage(error, "Could not restore dismissed ideas.")),
    })
  }

  const handleMakePictures = (idea: AiIdeaCard) => {
    setSelectedCreativeProductId(idea.productId)
    setTab("creative-kit")
  }

  const handleGenerate = () => {
    if (!canUpdate) return
    setGenerateError(null)
    generateMutation.mutate(
      {
        mode: writeMode,
        productId: writeProductId,
        topic: writeTopic,
        angle: writeAngle,
        language: writeLanguage,
        tone: writeTone,
        count: writeCount,
      },
      {
        onSuccess: (res) => setWriteResults(res.items),
        onError: (error) =>
          setGenerateError(getErrorMessage(error, "Could not generate drafts.")),
      }
    )
  }

  const handleSave = (draft: AiGeneratedDraft) => {
    if (!canCreate) return
    const key = getAiContentKey(draft)
    setSaveError(null)
    setSavingKey(key)
    createLibraryMutation.mutate(
      {
        mode: draft.mode,
        productId: draft.productId,
        productName: draft.productName,
        angle: draft.angle,
        language: draft.language,
        tone: draft.tone,
        title: draft.title,
        body: draft.body,
      },
      {
        onError: (error) =>
          setSaveError(getErrorMessage(error, "Could not save the draft.")),
        onSettled: () => setSavingKey((current) => (current === key ? null : current)),
      }
    )
  }

  const handleDeleteLibraryItem = (id: number, onSuccess: () => void) => {
    setDeleteError(null)
    deleteLibraryMutation.mutate(id, {
      onSuccess: () => onSuccess(),
      onError: (error) =>
        setDeleteError(getErrorMessage(error, "Could not delete the saved item.")),
    })
  }

  const handleSaveSettings = (input: AiUpdateSettingsInput, onDone?: () => void) => {
    if (!canUpdate) return
    setSettingsSaveError(null)
    setSettingsSaveSuccess(false)
    updateSettingsMutation.mutate(input, {
      onSuccess: () => {
        setSettingsSaveSuccess(true)
        onDone?.()
      },
      onError: (error) =>
        setSettingsSaveError(getErrorMessage(error, "Could not save settings.")),
    })
  }

  if (!canRead) {
    return (
      <div className="mx-auto w-full max-w-7xl p-4 sm:p-6">
        <div
          role="alert"
          className="flex items-start gap-3 rounded-md border border-(--border-light) bg-(--bg-surface) px-4 py-6 text-sm text-(--text-primary)"
        >
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-(--text-muted)" aria-hidden="true" />
          <div>
            <h1 className="font-semibold">Access denied</h1>
            <p className="mt-1 text-xs text-(--text-muted)">
              You need marketing read permission to open AI Studio.
            </p>
          </div>
        </div>
      </div>
    )
  }

  const productsErrorMessage = productsQuery.error
    ? getErrorMessage(productsQuery.error, "Could not load products.")
    : null
  const ideasErrorMessage = ideasQuery.error
    ? getErrorMessage(ideasQuery.error, "Could not load today's ideas.")
    : null
  const libraryErrorMessage = libraryQuery.error
    ? getErrorMessage(libraryQuery.error, "Could not load saved library.")
    : null
  const settingsErrorMessage = settingsQuery.error
    ? getErrorMessage(settingsQuery.error, "Could not load AI Studio settings.")
    : null
  const adDoctorErrorMessage = adDoctorQuery.error
    ? getErrorMessage(adDoctorQuery.error, "Could not load Ad Doctor status.")
    : null

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 p-4 sm:p-6">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-bold text-(--text-primary)">AI Studio</h1>
          <span className="inline-flex items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-2 py-0.5 text-xs font-medium text-(--text-muted)">
            {aiConnected ? "Connected" : "Template Preview"}
          </span>
          <span className="inline-flex items-center rounded-md border border-(--status-pending-bg) bg-(--status-pending-bg) px-2 py-0.5 text-xs font-medium text-(--status-pending-text)">
            Beta
          </span>
        </div>
        <p className="mt-1 text-xs text-(--text-muted)">
          Daily content ideas, ad copy, video scripts, and creatives powered by your shop data.
        </p>
      </div>

      <div className="border-b border-(--border-light)">
        <nav className="-mb-px flex gap-5 overflow-x-auto" aria-label="AI Studio tabs">
          {TABS.map((tab) => {
            const active = activeTab === tab.key
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setTab(tab.key)}
                className={[
                  "whitespace-nowrap border-b-2 px-0.5 pb-3 text-sm font-medium transition-colors",
                  active
                    ? "border-(--primary) text-(--primary)"
                    : "border-transparent text-(--text-muted) hover:text-(--text-primary)",
                ].join(" ")}
                aria-current={active ? "page" : undefined}
              >
                {tab.label}
              </button>
            )
          })}
        </nav>
      </div>

      {activeTab === "today" ? (
        <TodayTab
          ideas={ideasQuery.data?.items ?? []}
          dismissedCount={ideasQuery.data?.dismissedCount ?? 0}
          isLoading={ideasQuery.isPending}
          isFetching={ideasQuery.isFetching}
          errorMessage={ideasErrorMessage}
          actionError={ideasActionError}
          canUpdate={canUpdate}
          isDismissing={dismissIdeaMutation.isPending}
          isRestoring={restoreIdeasMutation.isPending}
          onRetry={() => void ideasQuery.refetch()}
          onRefresh={handleRefreshIdeas}
          onDismiss={handleDismissIdea}
          onRestoreDismissed={handleRestoreDismissed}
          onOpenSettings={() => setTab("settings")}
          onWriteAd={(idea) => openWriteWithIdea(idea, "ad_copy")}
          onVideoScript={(idea) => openWriteWithIdea(idea, "video_script")}
          onMakePictures={handleMakePictures}
        />
      ) : null}

      {activeTab === "write" ? (
        <WriteTab
          mode={writeMode}
          productId={writeProductId}
          topic={writeTopic}
          angle={writeAngle}
          language={writeLanguage}
          tone={writeTone}
          count={writeCount}
          products={productsQuery.data?.items ?? []}
          productsLoading={productsQuery.isPending}
          productsError={productsErrorMessage}
          onRetryProducts={() => void productsQuery.refetch()}
          usedToday={usedToday}
          dailyLimit={dailyLimit}
          results={writeResults}
          savedKeys={savedKeys}
          isGenerating={generateMutation.isPending}
          generateError={generateError}
          savingKey={savingKey}
          saveError={saveError}
          canUpdate={canUpdate}
          canCreate={canCreate}
          onModeChange={setWriteMode}
          onProductChange={setWriteProductId}
          onTopicChange={setWriteTopic}
          onAngleChange={setWriteAngle}
          onLanguageChange={setWriteLanguageOverride}
          onToneChange={setWriteToneOverride}
          onCountChange={setWriteCount}
          onGenerate={handleGenerate}
          onSave={handleSave}
          onOpenSettings={() => setTab("settings")}
        />
      ) : null}

      {activeTab === "creative-kit" ? (
        <CreativeKitTab
          products={productsQuery.data?.items ?? []}
          isLoading={productsQuery.isPending}
          errorMessage={productsErrorMessage}
          onRetry={() => void productsQuery.refetch()}
          selectedProductId={selectedCreativeProductId}
          onProductChange={setSelectedCreativeProductId}
        />
      ) : null}

      {activeTab === "ad-doctor" ? (
        <AdDoctorTab
          connected={adDoctorQuery.data?.connected ?? false}
          isLoading={adDoctorQuery.isPending}
          errorMessage={adDoctorErrorMessage}
          onRetry={() => void adDoctorQuery.refetch()}
          showSample={showAdDoctorSample}
          onShowSampleChange={setShowAdDoctorSample}
        />
      ) : null}

      {activeTab === "library" ? (
        <LibraryTab
          filter={libraryFilter}
          onFilterChange={setLibraryFilter}
          items={libraryQuery.data?.items ?? []}
          counts={
            libraryQuery.data?.counts ?? {
              all: 0,
              ad_copy: 0,
              video_script: 0,
              hooks: 0,
            }
          }
          isLoading={libraryQuery.isPending}
          errorMessage={libraryErrorMessage}
          onRetry={() => void libraryQuery.refetch()}
          canDelete={canDelete}
          isDeleting={deleteLibraryMutation.isPending}
          deleteError={deleteError}
          onDeleteConfirm={handleDeleteLibraryItem}
          onGoToWrite={() => setTab("write")}
        />
      ) : null}

      {activeTab === "settings" ? (
        <SettingsTab
          shopName={shopName}
          settings={settingsQuery.data}
          isLoading={settingsQuery.isPending}
          errorMessage={settingsErrorMessage}
          onRetry={() => void settingsQuery.refetch()}
          canUpdate={canUpdate}
          isSaving={updateSettingsMutation.isPending}
          saveError={settingsSaveError}
          saveSuccess={settingsSaveSuccess}
          onSave={handleSaveSettings}
        />
      ) : null}

      <div className="flex items-center gap-2 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 py-2 text-xs text-(--text-muted)">
        <FlaskConical className="h-4 w-4 shrink-0 text-(--primary)" aria-hidden="true" />
        <span>
          Template preview mode: ideas use real shop products and drafts are generated server-side
          without external AI API calls.
        </span>
      </div>
    </div>
  )
}
