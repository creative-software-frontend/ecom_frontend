import { useState } from "react"
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react"
import { ConfirmationDialog } from "../../common/ConfirmationDialog"
import { StatusBadge } from "../../common/StatusBadge"
import {
  LANDING_SECTION_TYPES,
  type LandingSectionItem,
  type LandingSectionType,
} from "../../../types/landingPages"
import { SECTION_META, cardClass } from "./builderUtils"

export type LandingLayersPanelProps = {
  sections: LandingSectionItem[]
  selectedSectionId: string | null
  onSelectSection: (sectionId: string) => void
  onMove: (index: number, direction: -1 | 1) => void
  onToggleVisible: (index: number) => void
  onRemove: (index: number) => void
  onAdd: (type: LandingSectionType) => void
}

export function LandingLayersPanel({
  sections,
  selectedSectionId,
  onSelectSection,
  onMove,
  onToggleVisible,
  onRemove,
  onAdd,
}: LandingLayersPanelProps) {
  const [pendingIndex, setPendingIndex] = useState<number | null>(null)
  const presentTypes = new Set(sections.map((section) => section.type))
  const missingTypes = LANDING_SECTION_TYPES.filter(
    (type) => !presentTypes.has(type)
  )
  const pendingSection = pendingIndex === null ? null : sections[pendingIndex] ?? null

  return (
    <div className="space-y-4">
      <div className={`${cardClass} p-4`}>
        <div className="mb-3">
          <h3 className="text-sm font-semibold text-(--text-primary)">Layers</h3>
          <p className="mt-1 text-xs text-(--text-muted)">
            Reorder, hide, edit or remove sections. The preview updates live.
          </p>
        </div>

        <div className="space-y-2">
          {sections.map((section, index) => {
            const label = section.label?.trim() || SECTION_META[section.type].label
            const active = selectedSectionId === section.id
            return (
              <div
                key={section.id}
                className={`rounded-md border p-2.5 ${
                  active
                    ? "border-(--primary) bg-(--primary-soft)/30"
                    : "border-(--border-light) bg-(--bg-app)"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-(--text-primary)">
                      {index + 1}. {label}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-(--text-muted)">
                      {SECTION_META[section.type].description}
                    </p>
                  </div>
                  {!section.visible ? (
                    <StatusBadge variant="warning" label="Hidden" />
                  ) : null}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => onMove(index, -1)}
                    aria-label={`Move ${label} up`}
                    title="Move Up"
                    className="inline-flex size-7 items-center justify-center rounded-md border border-(--border-light) bg-(--bg-surface) text-(--text-primary) hover:bg-(--bg-surface-hover) disabled:opacity-40"
                  >
                    <ArrowUp className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={index === sections.length - 1}
                    onClick={() => onMove(index, 1)}
                    aria-label={`Move ${label} down`}
                    title="Move Down"
                    className="inline-flex size-7 items-center justify-center rounded-md border border-(--border-light) bg-(--bg-surface) text-(--text-primary) hover:bg-(--bg-surface-hover) disabled:opacity-40"
                  >
                    <ArrowDown className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleVisible(index)}
                    aria-label={`${section.visible ? "Hide" : "Show"} ${label}`}
                    title={section.visible ? "Hide section" : "Show section"}
                    className="inline-flex size-7 items-center justify-center rounded-md border border-(--border-light) bg-(--bg-surface) text-(--text-primary) hover:bg-(--bg-surface-hover)"
                  >
                    {section.visible ? (
                      <Eye className="size-3.5" />
                    ) : (
                      <EyeOff className="size-3.5 text-(--text-muted)" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectSection(section.id)}
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-(--border-light) bg-(--bg-surface) px-2 text-xs font-medium text-(--text-primary) hover:bg-(--bg-surface-hover)"
                  >
                    <Pencil className="size-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    disabled={sections.length <= 1}
                    onClick={() => setPendingIndex(index)}
                    aria-label={`Remove ${label}`}
                    title={
                      sections.length <= 1
                        ? "Keep at least one section"
                        : "Remove section"
                    }
                    className="ml-auto inline-flex size-7 items-center justify-center rounded-md border border-(--border-light) bg-(--bg-surface) text-(--status-cancelled-text) hover:bg-(--status-cancelled-bg)/40 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      <div className={`${cardClass} p-4`}>
        <p className="text-xs font-semibold text-(--text-primary)">+ Add Section</p>
        <p className="mt-1 text-xs text-(--text-muted)">
          Add a section type that is not currently in the layer stack.
        </p>
        {missingTypes.length === 0 ? (
          <p className="mt-3 text-xs text-(--text-muted)">
            All section types are already on the page.
          </p>
        ) : (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {missingTypes.map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => onAdd(type)}
                className="inline-flex h-8 items-center gap-1 rounded-md border border-(--border-light) bg-(--bg-surface) px-2.5 text-xs font-medium text-(--text-primary) hover:bg-(--bg-surface-hover)"
              >
                <Plus className="size-3.5" />
                {SECTION_META[type].label}
              </button>
            ))}
          </div>
        )}
      </div>

      <ConfirmationDialog
        open={pendingSection !== null}
        title="Remove section?"
        description={
          pendingSection ? (
            <span>
              <span className="font-medium">
                {pendingSection.label?.trim() ||
                  SECTION_META[pendingSection.type].label}
              </span>{" "}
              will be removed from this landing page. You can add it again from
              + Add Section, but its items stay saved in the page config.
            </span>
          ) : (
            ""
          )
        }
        confirmLabel="Remove section"
        variant="danger"
        icon={Trash2}
        onCancel={() => setPendingIndex(null)}
        onConfirm={() => {
          if (pendingIndex !== null) onRemove(pendingIndex)
          setPendingIndex(null)
        }}
      />
    </div>
  )
}
