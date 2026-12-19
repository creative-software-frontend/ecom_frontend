import { useMemo, useState } from "react"
import { useSearchParams } from "react-router"
import { FlaskConical } from "lucide-react"
import { TodayTab } from "./ai-studio/TodayTab"
import { WriteTab } from "./ai-studio/WriteTab"
import { LibraryTab } from "./ai-studio/LibraryTab"
import { CreativeKitTab } from "./ai-studio/CreativeKitTab"
import { AdDoctorTab } from "./ai-studio/AdDoctorTab"
import { SettingsTab } from "./ai-studio/SettingsTab"
import {
  DEFAULT_AUTOMATION_SETTINGS,
  DEFAULT_BRAND_VOICE,
  TODAY_IDEAS_A,
  TODAY_IDEAS_B,
  type AiStudioTab,
  type Angle,
  type AutomationSettings,
  type BrandVoiceSettings,
  type GeneratedItem,
  type IdeaCard,
  type Language,
  type LibraryItem,
  type Tone,
  type WriteMode,
} from "./ai-studio/aiStudioMock"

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

function defaultAngleForMode(mode: WriteMode): Angle {
  if (mode === "video_script") return "story"
  if (mode === "hooks") return "urgency"
  return "offer"
}

export default function AiStudioPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const tabParam = searchParams.get("tab")
  const activeTab: AiStudioTab = isTab(tabParam) ? tabParam : "today"

  const [ideaBatch, setIdeaBatch] = useState<"a" | "b">("a")
  const [dismissedIdeaIds, setDismissedIdeaIds] = useState<Set<string>>(new Set())

  const [writeMode, setWriteMode] = useState<WriteMode>("ad_copy")
  const [writeProductId, setWriteProductId] = useState<number | null>(null)
  const [writeTopic, setWriteTopic] = useState("")
  const [writeAngle, setWriteAngle] = useState<Angle>("offer")
  const [writeLanguage, setWriteLanguage] = useState<Language>("bangla_english")
  const [writeTone, setWriteTone] = useState<Tone>("friendly")
  const [writeCount, setWriteCount] = useState<1 | 3 | 5>(3)
  const [usedToday, setUsedToday] = useState(0)
  const [writeResults, setWriteResults] = useState<GeneratedItem[]>([])

  const [libraryItems, setLibraryItems] = useState<LibraryItem[]>([])
  const [selectedCreativeProductId, setSelectedCreativeProductId] = useState<number | null>(null)

  const [brandVoice, setBrandVoice] = useState<BrandVoiceSettings>(DEFAULT_BRAND_VOICE)
  const [automationSettings, setAutomationSettings] = useState<AutomationSettings>(
    DEFAULT_AUTOMATION_SETTINGS,
  )
  const [showAdDoctorSample, setShowAdDoctorSample] = useState(false)

  const dailyLimit = 40

  const ideas = useMemo(() => {
    const source = ideaBatch === "a" ? TODAY_IDEAS_A : TODAY_IDEAS_B
    return source.filter((idea) => !dismissedIdeaIds.has(idea.id))
  }, [ideaBatch, dismissedIdeaIds])

  const savedIds = useMemo(() => new Set(libraryItems.map((item) => item.id)), [libraryItems])

  const setTab = (tab: AiStudioTab) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev)
      next.set("tab", tab)
      return next
    })
  }

  const openWriteWithIdea = (idea: IdeaCard, mode: WriteMode) => {
    setWriteMode(mode)
    setWriteProductId(idea.productId ?? null)
    setWriteAngle(defaultAngleForMode(mode))
    if (idea.kind === "season" && !idea.productId) {
      setWriteTopic((current) => current || "Seasonal campaign")
    }
    setTab("write")
  }

  const handleRefreshIdeas = () => {
    setIdeaBatch((current) => (current === "a" ? "b" : "a"))
    setDismissedIdeaIds(new Set())
  }

  const handleDismissIdea = (id: string) => {
    setDismissedIdeaIds((current) => {
      const next = new Set(current)
      next.add(id)
      return next
    })
  }

  const handleRestoreDismissed = () => {
    setDismissedIdeaIds(new Set())
  }

  const handleMakePictures = (idea: IdeaCard) => {
    setSelectedCreativeProductId(idea.productId ?? null)
    setTab("creative-kit")
  }

  const handleGenerate = (items: GeneratedItem[]) => {
    setWriteResults(items)
    setUsedToday((current) => Math.min(dailyLimit, current + items.length))
  }

  const handleSave = (item: GeneratedItem) => {
    setLibraryItems((current) => {
      if (current.some((existing) => existing.id === item.id)) return current
      const saved: LibraryItem = { ...item, savedAt: new Date().toISOString() }
      return [saved, ...current]
    })
  }

  const handleDeleteLibraryItem = (id: string) => {
    setLibraryItems((current) => current.filter((item) => item.id !== id))
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 p-4 sm:p-6">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-bold text-(--text-primary)">AI Studio</h1>
          <span className="inline-flex items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-2 py-0.5 text-xs font-medium text-(--text-muted)">
            UI Preview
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
          ideas={ideas}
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
          usedToday={usedToday}
          dailyLimit={dailyLimit}
          results={writeResults}
          savedIds={savedIds}
          onModeChange={setWriteMode}
          onProductChange={setWriteProductId}
          onTopicChange={setWriteTopic}
          onAngleChange={setWriteAngle}
          onLanguageChange={setWriteLanguage}
          onToneChange={setWriteTone}
          onCountChange={setWriteCount}
          onGenerate={handleGenerate}
          onSave={handleSave}
          onOpenSettings={() => setTab("settings")}
        />
      ) : null}

      {activeTab === "creative-kit" ? (
        <CreativeKitTab
          selectedProductId={selectedCreativeProductId}
          onProductChange={setSelectedCreativeProductId}
        />
      ) : null}

      {activeTab === "ad-doctor" ? (
        <AdDoctorTab
          showSample={showAdDoctorSample}
          onShowSampleChange={setShowAdDoctorSample}
        />
      ) : null}

      {activeTab === "library" ? (
        <LibraryTab
          items={libraryItems}
          onDelete={handleDeleteLibraryItem}
          onGoToWrite={() => setTab("write")}
        />
      ) : null}

      {activeTab === "settings" ? (
        <SettingsTab
          brandVoice={brandVoice}
          onBrandVoiceChange={setBrandVoice}
          automationSettings={automationSettings}
          onAutomationChange={setAutomationSettings}
        />
      ) : null}

      <div className="flex items-center gap-2 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 py-2 text-xs text-(--text-muted)">
        <FlaskConical className="h-4 w-4 shrink-0 text-(--primary)" aria-hidden="true" />
        <span>
          Preview mode: content is generated locally from mock shop data. No AI API calls are made.
        </span>
      </div>
    </div>
  )
}
