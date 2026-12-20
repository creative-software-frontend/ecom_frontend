import { useMemo, useState } from "react"
import {
  ArrowRightLeft,
  Phone,
  PhoneIncoming,
  PhoneMissed,
  PhoneOutgoing,
  Search,
} from "lucide-react"
import { EmptyState } from "../../../common/EmptyState"
import { InlineNotice } from "../../../common/InlineNotice"
import { StatusBadge } from "../../../common/StatusBadge"
import type {
  HumanCallQueue,
  HumanCallSettings,
  HumanCallTask,
  HumanTeamMember,
} from "./callCenterMock"
import { formatBdtAmount, formatDuration } from "./callCenterMock"

type HumanCallSectionProps = {
  showSample: boolean
  tasks: HumanCallTask[]
  onTasksChange: (tasks: HumanCallTask[]) => void
  settings: HumanCallSettings
  onSettingsChange: (settings: HumanCallSettings) => void
  teamMembers: HumanTeamMember[]
}

type NoticeState = { variant: "success" | "error"; message: string } | null

type HumanSubTab = "home" | "workspace" | "follow-ups" | "assign" | "team" | "reports" | "settings"

type RecentCallRow = {
  id: string
  phone: string
  customerName: string
  createdAt: string
  durationSec: number
  status: "answered" | "missed"
  direction: "incoming" | "outgoing"
}

const SUB_TABS: { id: HumanSubTab; label: string }[] = [
  { id: "home", label: "Home" },
  { id: "workspace", label: "Workspace" },
  { id: "follow-ups", label: "Follow-ups" },
  { id: "assign", label: "Assign" },
  { id: "team", label: "Team" },
  { id: "reports", label: "Reports" },
  { id: "settings", label: "Settings" },
]

const QUEUES: { id: HumanCallQueue; label: string }[] = [
  { id: "new", label: "New" },
  { id: "callback", label: "Callback" },
  { id: "retry", label: "Retry" },
  { id: "done", label: "Done" },
]

const SAMPLE_RECENT_CALLS: RecentCallRow[] = [
  {
    id: "rc-1",
    phone: "01711000001",
    customerName: "Rahim Uddin",
    createdAt: "Today, 6:42 PM",
    durationSec: 58,
    status: "answered",
    direction: "outgoing",
  },
  {
    id: "rc-2",
    phone: "01822000002",
    customerName: "Nusrat Jahan",
    createdAt: "Today, 6:18 PM",
    durationSec: 0,
    status: "missed",
    direction: "outgoing",
  },
  {
    id: "rc-3",
    phone: "01933000003",
    customerName: "Mahmud Hasan",
    createdAt: "Today, 5:55 PM",
    durationSec: 126,
    status: "answered",
    direction: "incoming",
  },
  {
    id: "rc-4",
    phone: "01644000004",
    customerName: "Sharmin Akter",
    createdAt: "Today, 5:21 PM",
    durationSec: 0,
    status: "missed",
    direction: "outgoing",
  },
]

const SAMPLE_MISSED_CALLBACKS = [
  { id: "mc-1", customerName: "Sharmin Akter", phone: "01644000004", when: "Today, 5:21 PM", note: "No answer on first attempt" },
  { id: "mc-2", customerName: "Biplob Das", phone: "01556005005", when: "Today, 4:05 PM", note: "Call ended before pickup" },
]

function ToggleSwitch({
  label,
  checked,
  onChange,
  description,
  disabled,
}: {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
  description?: string
  disabled?: boolean
}) {
  return (
    <label className={`flex items-start gap-3 ${disabled ? "opacity-60" : ""}`}>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
          checked
            ? "border-(--primary) bg-(--primary)"
            : "border-(--border-light) bg-(--bg-surface-hover)"
        } ${disabled ? "cursor-not-allowed" : "cursor-pointer"}`}
      >
        <span
          className={`inline-block size-4 rounded-full bg-(--bg-surface) transition-transform ${
            checked ? "translate-x-6" : "translate-x-1"
          }`}
        />
      </button>
      <span className="min-w-0">
        <span className="block text-sm font-medium text-(--text-primary)">{label}</span>
        {description ? <span className="mt-0.5 block text-xs text-(--text-muted)">{description}</span> : null}
      </span>
    </label>
  )
}

function queueBadgeVariant(queue: HumanCallQueue): "info" | "warning" | "primary" | "success" {
  if (queue === "new") return "info"
  if (queue === "callback") return "warning"
  if (queue === "retry") return "primary"
  return "success"
}

export function HumanCallSection({
  showSample,
  tasks,
  onTasksChange,
  settings,
  onSettingsChange,
  teamMembers,
}: HumanCallSectionProps) {
  const [subTab, setSubTab] = useState<HumanSubTab>("home")
  const [notice, setNotice] = useState<NoticeState>(null)
  const [quickCallNumber, setQuickCallNumber] = useState("")
  const [selectedQueue, setSelectedQueue] = useState<HumanCallQueue>("new")
  const [taskSearch, setTaskSearch] = useState("")
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(tasks[0]?.id ?? null)
  const [noteDraft, setNoteDraft] = useState("")
  const [showManualLog, setShowManualLog] = useState(false)
  const [manualLog, setManualLog] = useState({ outcome: "Answered", duration: "", summary: "" })
  const [settingsDraft, setSettingsDraft] = useState<HumanCallSettings>(settings)
  const [newOtherNumber, setNewOtherNumber] = useState("")

  const selectedTask = useMemo(
    () => tasks.find((task) => task.id === selectedTaskId) ?? null,
    [tasks, selectedTaskId]
  )

  const visibleTasks = useMemo(() => {
    const q = taskSearch.trim().toLowerCase()
    return tasks.filter((task) => {
      if (task.queue !== selectedQueue) return false
      if (!q) return true
      return (
        task.orderNumber.toLowerCase().includes(q) ||
        task.customerName.toLowerCase().includes(q) ||
        task.phone.includes(q)
      )
    })
  }, [tasks, selectedQueue, taskSearch])

  const queueCounts = useMemo(() => {
    const counts: Record<HumanCallQueue, number> = { new: 0, callback: 0, retry: 0, done: 0 }
    for (const task of tasks) counts[task.queue] += 1
    return counts
  }, [tasks])

  const recentCalls = showSample ? SAMPLE_RECENT_CALLS : []
  const missedCallbacks = showSample ? SAMPLE_MISSED_CALLBACKS : []

  const todayMetrics = useMemo(() => {
    if (!showSample) {
      return { totalCalls: 0, answered: 0, missed: 0, talkTimeSec: 0 }
    }
    const answered = SAMPLE_RECENT_CALLS.filter((c) => c.status === "answered").length
    const missed = SAMPLE_RECENT_CALLS.filter((c) => c.status === "missed").length
    const talkTimeSec = SAMPLE_RECENT_CALLS.reduce((sum, c) => sum + c.durationSec, 0)
    return { totalCalls: SAMPLE_RECENT_CALLS.length, answered, missed, talkTimeSec }
  }, [showSample])

  const selectTask = (task: HumanCallTask) => {
    setSelectedTaskId(task.id)
    setNoteDraft(task.note)
    setNotice(null)
  }

  const updateTask = (taskId: string, patch: Partial<HumanCallTask>) => {
    onTasksChange(tasks.map((task) => (task.id === taskId ? { ...task, ...patch } : task)))
  }

  const moveTask = (taskId: string, queue: HumanCallQueue, outcome: string) => {
    updateTask(taskId, { queue, lastOutcome: outcome })
    setNotice({ variant: "success", message: `Task moved to ${queue} (${outcome}). Preview only.` })
  }

  const handlePull = () => {
    const next = tasks.find((task) => task.queue === "new")
    if (!next) {
      setNotice({ variant: "error", message: "No task available in New queue to pull." })
      return
    }
    setSelectedQueue("new")
    selectTask(next)
    setNotice({ variant: "success", message: `Pulled ${next.orderNumber} into workspace.` })
  }

  const handleQuickCall = () => {
    const trimmed = quickCallNumber.trim()
    if (!trimmed) {
      setNotice({ variant: "error", message: "Enter a phone number before starting a call." })
      return
    }
    setNotice({ variant: "success", message: `Preview mode: call would start to ${trimmed}. No real call placed.` })
  }

  const handleSaveNote = () => {
    if (!selectedTask) return
    updateTask(selectedTask.id, { note: noteDraft })
    setNotice({ variant: "success", message: `Note saved for ${selectedTask.orderNumber} (preview).` })
  }

  const handleSaveSettings = () => {
    onSettingsChange(settingsDraft)
    setNotice({ variant: "success", message: "Human Call settings saved locally. No backend API was called." })
  }

  const toggleMember = (id: number) => {
    setSettingsDraft((prev) => {
      const exists = prev.selectedMemberIds.includes(id)
      return {
        ...prev,
        selectedMemberIds: exists
          ? prev.selectedMemberIds.filter((memberId) => memberId !== id)
          : [...prev.selectedMemberIds, id],
      }
    })
  }

  const addOtherNumber = () => {
    const trimmed = newOtherNumber.trim()
    if (!trimmed) return
    if (settingsDraft.otherNumbers.includes(trimmed)) {
      setNotice({ variant: "error", message: "That number is already in the list." })
      return
    }
    setSettingsDraft((prev) => ({ ...prev, otherNumbers: [...prev.otherNumbers, trimmed] }))
    setNewOtherNumber("")
  }

  const removeOtherNumber = (value: string) => {
    setSettingsDraft((prev) => ({ ...prev, otherNumbers: prev.otherNumbers.filter((n) => n !== value) }))
  }

  const openInWorkspace = (taskId: string) => {
    const task = tasks.find((t) => t.id === taskId)
    if (!task) return
    setSubTab("workspace")
    setSelectedQueue(task.queue)
    selectTask(task)
  }

  const handleAssign = (taskId: string, assigneeId: number | null) => {
    updateTask(taskId, { assigneeId })
    const member = teamMembers.find((m) => m.id === assigneeId)
    setNotice({
      variant: "success",
      message: member
        ? `Task assigned to ${member.name} (preview).`
        : "Task unassigned (preview).",
    })
  }

  const reportRows = useMemo(() => {
    return teamMembers.map((member) => {
      const handled = tasks.filter((task) => task.assigneeId === member.id && task.queue === "done").length
      const active = tasks.filter((task) => task.assigneeId === member.id && task.queue !== "done").length
      return { member, handled, active }
    })
  }, [teamMembers, tasks])

  return (
    <div className="space-y-6">
      <div className="overflow-x-auto border-b border-(--border-light)">
        <div className="flex min-w-max gap-0">
          {SUB_TABS.map((tab) => {
            const active = subTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`border-b-2 px-4 py-2.5 text-sm font-medium whitespace-nowrap transition-colors ${
                  active
                    ? "border-(--primary) text-(--primary)"
                    : "border-transparent text-(--text-muted) hover:text-(--text-primary)"
                }`}
              >
                {tab.label}
              </button>
            )
          })}
        </div>
      </div>

      {notice ? (
        <InlineNotice
          variant={notice.variant}
          message={notice.message}
          onDismiss={() => setNotice(null)}
          dismissLabel="Dismiss notice"
          className={`flex items-start justify-between gap-3 rounded-md border px-3 py-2 text-sm ${
            notice.variant === "success"
              ? "border-(--status-delivered-bg) bg-(--status-delivered-bg)/50 text-(--status-delivered-text)"
              : "border-(--status-cancelled-bg) bg-(--status-cancelled-bg)/50 text-(--status-cancelled-text)"
          }`}
          dismissClassName="shrink-0 text-xs font-medium underline underline-offset-2"
        />
      ) : null}

      {subTab === "home" ? (
        <div className="space-y-6">
          <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
              <div className="flex-1">
                <p className="text-sm font-semibold text-(--text-primary)">Who would you like to call?</p>
                <p className="mt-1 text-xs text-(--text-muted)">
                  Enter a customer number and start a quick manual call. Preview only.
                </p>
                <div className="mt-4 max-w-md">
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-medium text-(--text-primary)">Phone number</span>
                    <input
                      value={quickCallNumber}
                      onChange={(e) => setQuickCallNumber(e.target.value)}
                      placeholder="01XXXXXXXXX"
                      className="h-10 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm text-(--text-primary) outline-none transition-colors focus:border-(--primary)"
                    />
                  </label>
                </div>
              </div>
              <button
                type="button"
                onClick={handleQuickCall}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-(--primary) px-5 text-sm font-medium text-white transition-colors hover:bg-(--primary-hover)"
              >
                <Phone className="size-4" />
                Call Now
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard label="Total Calls" value={String(todayMetrics.totalCalls)} hint="Today" />
            <MetricCard label="Answered" value={String(todayMetrics.answered)} hint="Today" valueClassName="text-(--status-delivered-text)" />
            <MetricCard label="Missed" value={String(todayMetrics.missed)} hint="Today" valueClassName="text-(--status-cancelled-text)" />
            <MetricCard label="Talk Time" value={formatDuration(todayMetrics.talkTimeSec)} hint="Today" />
          </div>

          <div className="rounded-md border border-(--border-light) bg-(--bg-surface)">
            <div className="border-b border-(--border-light) px-4 py-3">
              <h3 className="text-sm font-semibold text-(--text-primary)">Missed callbacks</h3>
              <p className="mt-0.5 text-xs text-(--text-muted)">Customers who missed your call and may need a quick follow-up.</p>
            </div>
            {missedCallbacks.length === 0 ? (
              <EmptyState
                title="No missed callbacks"
                description="Missed calls that need a callback will appear here."
                className="flex flex-col items-center justify-center px-6 py-10 text-center"
                titleClassName="text-sm font-semibold text-(--text-primary)"
                descriptionClassName="mt-1 max-w-sm text-xs text-(--text-muted)"
              />
            ) : (
              <div className="divide-y divide-(--border-light)">
                {missedCallbacks.map((row) => (
                  <div key={row.id} className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-medium text-(--text-primary)">{row.customerName}</p>
                        <span className="text-xs text-(--text-muted) tabular-nums">{row.phone}</span>
                      </div>
                      <p className="mt-0.5 text-xs text-(--text-muted)">{row.note} · <span className="tabular-nums">{row.when}</span></p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setQuickCallNumber(row.phone)
                        setNotice({ variant: "success", message: `Number loaded for callback: ${row.phone} (preview).` })
                      }}
                      className="inline-flex h-8 items-center justify-center rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
                    >
                      Call back
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-md border border-(--border-light) bg-(--bg-surface)">
            <div className="border-b border-(--border-light) px-4 py-3">
              <h3 className="text-sm font-semibold text-(--text-primary)">Recent calls</h3>
              <p className="mt-0.5 text-xs text-(--text-muted)">Latest human-call activity for today.</p>
            </div>
            {recentCalls.length === 0 ? (
              <EmptyState
                title="No recent calls"
                description="Recent calls will appear here when sample data is enabled."
                className="flex flex-col items-center justify-center px-6 py-10 text-center"
                titleClassName="text-sm font-semibold text-(--text-primary)"
                descriptionClassName="mt-1 max-w-sm text-xs text-(--text-muted)"
              />
            ) : (
              <div className="divide-y divide-(--border-light)">
                {recentCalls.map((row) => (
                  <div key={row.id} className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-md bg-(--bg-surface-hover) text-(--text-primary)">
                        {row.status === "missed" ? (
                          <PhoneMissed className="size-4 text-(--status-cancelled-text)" />
                        ) : row.direction === "incoming" ? (
                          <PhoneIncoming className="size-4 text-(--status-delivered-text)" />
                        ) : (
                          <PhoneOutgoing className="size-4 text-(--primary)" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-medium text-(--text-primary)">{row.customerName}</p>
                          <span className="text-xs text-(--text-muted) tabular-nums">{row.phone}</span>
                          <StatusBadge
                            variant={row.status === "answered" ? "success" : "danger"}
                            label={row.status === "answered" ? "Answered" : "Missed"}
                          />
                        </div>
                        <p className="mt-0.5 text-xs text-(--text-muted)">
                          <span className="tabular-nums">{row.createdAt}</span> · <span className="tabular-nums">{formatDuration(row.durationSec)}</span>
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setQuickCallNumber(row.phone)
                        setNotice({ variant: "success", message: `Ready to call back ${row.phone} (preview).` })
                      }}
                      className="inline-flex h-8 w-8 items-center justify-center self-start rounded-md border border-(--border-light) bg-(--bg-surface) text-(--text-muted) transition-colors hover:bg-(--bg-surface-hover) hover:text-(--text-primary)"
                      aria-label={`Call back ${row.phone}`}
                      title="Call back"
                    >
                      <Phone className="size-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}

      {subTab === "workspace" ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[270px_minmax(0,1fr)_280px]">
            <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-(--text-primary)">Queue</p>
                <button
                  type="button"
                  onClick={handlePull}
                  className="inline-flex h-8 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-2.5 text-xs font-medium text-(--text-primary) hover:bg-(--bg-surface-hover)"
                >
                  Pull
                </button>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {QUEUES.map((queue) => {
                  const active = selectedQueue === queue.id
                  return (
                    <button
                      key={queue.id}
                      type="button"
                      onClick={() => setSelectedQueue(queue.id)}
                      className={`rounded-md border px-2.5 py-2 text-left transition-colors ${
                        active
                          ? "border-(--primary) bg-(--primary-soft) text-(--primary)"
                          : "border-(--border-light) bg-(--bg-surface) text-(--text-muted) hover:text-(--text-primary)"
                      }`}
                    >
                      <span className="block text-xs font-medium">{queue.label}</span>
                      <span className="mt-0.5 block text-sm font-semibold tabular-nums">{queueCounts[queue.id]}</span>
                    </button>
                  )
                })}
              </div>
              <label className="mt-3 block">
                <span className="sr-only">Search tasks</span>
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-(--text-muted)" />
                  <input
                    value={taskSearch}
                    onChange={(e) => setTaskSearch(e.target.value)}
                    placeholder="Search order / phone"
                    className="h-9 w-full rounded-md border border-(--border-light) bg-(--bg-surface) pr-3 pl-9 text-sm text-(--text-primary) outline-none transition-colors focus:border-(--primary)"
                  />
                </div>
              </label>
              <div className="mt-3 space-y-2">
                {visibleTasks.length === 0 ? (
                  <div className="rounded-md border border-dashed border-(--border-light) bg-(--bg-app) px-3 py-6 text-center text-xs text-(--text-muted)">
                    No tasks in this queue.
                  </div>
                ) : (
                  visibleTasks.map((task) => {
                    const active = task.id === selectedTaskId
                    return (
                      <button
                        key={task.id}
                        type="button"
                        onClick={() => selectTask(task)}
                        className={`w-full rounded-md border px-3 py-2 text-left transition-colors ${
                          active
                            ? "border-(--primary) bg-(--primary-soft)"
                            : "border-(--border-light) bg-(--bg-surface) hover:bg-(--bg-surface-hover)"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-medium text-(--text-primary)">{task.orderNumber}</span>
                          <span className="text-xs text-(--text-muted) tabular-nums">{formatBdtAmount(task.codAmountBdt)}</span>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-(--text-muted)">{task.customerName}</p>
                        <p className="mt-0.5 text-xs text-(--text-muted) tabular-nums">{task.phone}</p>
                      </button>
                    )
                  })
                )}
              </div>
            </div>

            <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-(--text-primary)">Order context</p>
                  <p className="mt-0.5 text-xs text-(--text-muted)">Review order details before calling the customer.</p>
                </div>
                {selectedTask ? <StatusBadge variant={queueBadgeVariant(selectedTask.queue)} label={selectedTask.queue.toUpperCase()} /> : null}
              </div>
              {!selectedTask ? (
                <EmptyState
                  title="No task selected"
                  description="Select a task from the queue to see order details and start calling."
                  className="mt-6 flex flex-col items-center justify-center rounded-md border border-dashed border-(--border-light) bg-(--bg-app) px-6 py-12 text-center"
                  titleClassName="text-sm font-semibold text-(--text-primary)"
                  descriptionClassName="mt-1 max-w-sm text-xs text-(--text-muted)"
                />
              ) : (
                <div className="mt-4 space-y-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <InfoField label="Order" value={selectedTask.orderNumber} />
                    <InfoField label="COD amount" value={formatBdtAmount(selectedTask.codAmountBdt)} mono />
                    <InfoField label="Customer" value={selectedTask.customerName} />
                    <InfoField label="Phone" value={selectedTask.phone} mono />
                  </div>
                  <InfoField label="Items" value={selectedTask.itemsSummary} />
                  <InfoField label="Address" value={selectedTask.address} />
                  <InfoField label="Last outcome" value={selectedTask.lastOutcome ?? "No previous outcome"} />
                </div>
              )}
            </div>

            <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
              <p className="text-sm font-semibold text-(--text-primary)">Call panel</p>
              <p className="mt-0.5 text-xs text-(--text-muted)">Call the customer and record the outcome.</p>
              <div className="mt-4 space-y-3">
                <button
                  type="button"
                  onClick={() => {
                    if (!selectedTask) {
                      setNotice({ variant: "error", message: "Select a task before starting a call." })
                      return
                    }
                    setNotice({ variant: "success", message: `Preview mode: calling ${selectedTask.phone} for ${selectedTask.orderNumber}.` })
                  }}
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-md bg-(--primary) px-4 text-sm font-medium text-white transition-colors hover:bg-(--primary-hover)"
                >
                  <Phone className="size-4" />
                  Call
                </button>
                <button
                  type="button"
                  onClick={() => setNotice({ variant: "success", message: "Preview mode: softphone is not connected in this build." })}
                  className="inline-flex h-10 w-full items-center justify-center rounded-md border border-(--border-light) bg-(--bg-surface) px-4 text-sm font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover)"
                >
                  Open Softphone
                </button>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-(--text-primary)">Note</span>
                  <textarea
                    value={selectedTask ? noteDraft : ""}
                    onChange={(e) => setNoteDraft(e.target.value)}
                    disabled={!selectedTask}
                    rows={4}
                    placeholder={selectedTask ? "Add call note..." : "Select a task to add a note"}
                    className="w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 py-2 text-sm text-(--text-primary) outline-none transition-colors focus:border-(--primary) disabled:cursor-not-allowed disabled:bg-(--bg-app)"
                  />
                </label>
                <button
                  type="button"
                  onClick={handleSaveNote}
                  disabled={!selectedTask}
                  className="inline-flex h-9 items-center justify-center rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm font-medium text-(--text-primary) transition-colors hover:bg-(--bg-surface-hover) disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Save note
                </button>

                <div className="rounded-md border border-(--border-light)">
                  <button
                    type="button"
                    onClick={() => setShowManualLog((v) => !v)}
                    className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm font-medium text-(--text-primary)"
                    aria-expanded={showManualLog}
                  >
                    <span>Manual Call Log</span>
                    <span className="text-xs text-(--text-muted)">{showManualLog ? "Hide" : "Show"}</span>
                  </button>
                  {showManualLog ? (
                    <div className="space-y-3 border-t border-(--border-light) px-3 py-3">
                      <label className="block">
                        <span className="mb-1.5 block text-xs font-medium text-(--text-primary)">Outcome</span>
                        <select
                          value={manualLog.outcome}
                          onChange={(e) => setManualLog((prev) => ({ ...prev, outcome: e.target.value }))}
                          className="h-9 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm text-(--text-primary) outline-none focus:border-(--primary)"
                        >
                          <option>Answered</option>
                          <option>No answer</option>
                          <option>Busy</option>
                          <option>Switched off</option>
                          <option>Wrong number</option>
                        </select>
                      </label>
                      <label className="block">
                        <span className="mb-1.5 block text-xs font-medium text-(--text-primary)">Duration (seconds)</span>
                        <input
                          value={manualLog.duration}
                          onChange={(e) => setManualLog((prev) => ({ ...prev, duration: e.target.value }))}
                          inputMode="numeric"
                          placeholder="60"
                          className="h-9 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm text-(--text-primary) outline-none focus:border-(--primary)"
                        />
                      </label>
                      <label className="block">
                        <span className="mb-1.5 block text-xs font-medium text-(--text-primary)">Summary</span>
                        <input
                          value={manualLog.summary}
                          onChange={(e) => setManualLog((prev) => ({ ...prev, summary: e.target.value }))}
                          placeholder="Short call summary"
                          className="h-9 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm text-(--text-primary) outline-none focus:border-(--primary)"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          if (!selectedTask) {
                            setNotice({ variant: "error", message: "Select a task before saving a manual log." })
                            return
                          }
                          setNotice({ variant: "success", message: `Manual log saved for ${selectedTask.orderNumber} (preview).` })
                          setManualLog({ outcome: "Answered", duration: "", summary: "" })
                        }}
                        className="inline-flex h-9 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm font-medium text-(--text-primary) hover:bg-(--bg-surface-hover)"
                      >
                        Save manual log
                      </button>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          </div>

          {selectedTask ? (
            <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-3">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-medium text-(--text-primary)">Quick outcome for {selectedTask.orderNumber}</p>
                  <p className="mt-0.5 text-xs text-(--text-muted)">Update task status without leaving the workspace.</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <ActionButton label="Confirm (1)" onClick={() => moveTask(selectedTask.id, "done", "Confirmed")} tone="primary" />
                  <ActionButton label="Cancel (2)" onClick={() => moveTask(selectedTask.id, "done", "Cancelled")} />
                  <ActionButton label="No Response (3)" onClick={() => moveTask(selectedTask.id, "retry", "No response")} />
                  <ActionButton label="Call Back Later (4)" onClick={() => moveTask(selectedTask.id, "callback", "Callback requested")} />
                </div>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {subTab === "follow-ups" ? (
        <div className="rounded-md border border-(--border-light) bg-(--bg-surface)">
          <div className="border-b border-(--border-light) px-4 py-3">
            <h3 className="text-sm font-semibold text-(--text-primary)">Follow-ups</h3>
            <p className="mt-0.5 text-xs text-(--text-muted)">Customers scheduled for callback.</p>
          </div>
          {tasks.filter((task) => task.queue === "callback").length === 0 ? (
            <EmptyState
              title="No follow-ups"
              description="Tasks moved to Callback will appear here."
              className="flex flex-col items-center justify-center px-6 py-10 text-center"
              titleClassName="text-sm font-semibold text-(--text-primary)"
              descriptionClassName="mt-1 max-w-sm text-xs text-(--text-muted)"
            />
          ) : (
            <div className="divide-y divide-(--border-light)">
              {tasks.filter((task) => task.queue === "callback").map((task) => (
                <div key={task.id} className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-medium text-(--text-primary)">{task.orderNumber}</p>
                      <span className="text-xs text-(--text-muted)">{task.customerName}</span>
                      <span className="text-xs text-(--text-muted) tabular-nums">{task.phone}</span>
                    </div>
                    <p className="mt-0.5 text-xs text-(--text-muted)">{task.note || "No note added."}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openInWorkspace(task.id)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) hover:bg-(--bg-surface-hover)"
                  >
                    <ArrowRightLeft className="size-3.5" />
                    Open in Workspace
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {subTab === "assign" ? (
        <div className="rounded-md border border-(--border-light) bg-(--bg-surface)">
          <div className="border-b border-(--border-light) px-4 py-3">
            <h3 className="text-sm font-semibold text-(--text-primary)">Assign tasks</h3>
            <p className="mt-0.5 text-xs text-(--text-muted)">Preview assignment of call tasks to team members.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-(--border-light) bg-(--bg-app) text-left text-xs font-semibold tracking-wider text-(--text-muted) uppercase">
                  <th className="px-4 py-3">Order</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Queue</th>
                  <th className="px-4 py-3">Assignee</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-(--border-light)">
                {tasks.map((task) => (
                  <tr key={task.id}>
                    <td className="px-4 py-3 font-medium text-(--text-primary)">{task.orderNumber}</td>
                    <td className="px-4 py-3 text-(--text-muted)">
                      <div>{task.customerName}</div>
                      <div className="text-xs tabular-nums">{task.phone}</div>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge variant={queueBadgeVariant(task.queue)} label={task.queue} />
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={task.assigneeId ?? ""}
                        onChange={(e) => {
                          const raw = e.target.value
                          handleAssign(task.id, raw ? Number(raw) : null)
                        }}
                        className="h-9 min-w-44 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm text-(--text-primary) outline-none focus:border-(--primary)"
                      >
                        <option value="">Unassigned</option>
                        {teamMembers.map((member) => (
                          <option key={member.id} value={member.id}>
                            {member.name}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {subTab === "team" ? (
        <div className="rounded-md border border-(--border-light) bg-(--bg-surface)">
          <div className="border-b border-(--border-light) px-4 py-3">
            <h3 className="text-sm font-semibold text-(--text-primary)">Team</h3>
            <p className="mt-0.5 text-xs text-(--text-muted)">Mock agent roster for Human Call operations.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-(--border-light) bg-(--bg-app) text-left text-xs font-semibold tracking-wider text-(--text-muted) uppercase">
                  <th className="px-4 py-3">Agent</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Phone</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Handled Today</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-(--border-light)">
                {teamMembers.map((member) => (
                  <tr key={member.id}>
                    <td className="px-4 py-3 font-medium text-(--text-primary)">{member.name}</td>
                    <td className="px-4 py-3 text-(--text-muted)">{member.role}</td>
                    <td className="px-4 py-3 text-(--text-muted) tabular-nums">{member.phone}</td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        variant={member.status === "online" ? "success" : "inactive"}
                        label={member.status === "online" ? "Online" : "Offline"}
                      />
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-(--text-primary) tabular-nums">{member.handledToday}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {subTab === "reports" ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard label="Handled Today" value={String(teamMembers.reduce((s, m) => s + m.handledToday, 0))} hint="All agents" />
            <MetricCard label="Open Tasks" value={String(tasks.filter((t) => t.queue !== "done").length)} hint="New / Callback / Retry" />
            <MetricCard label="Completed" value={String(tasks.filter((t) => t.queue === "done").length)} hint="Done queue" />
            <MetricCard label="Online Agents" value={String(teamMembers.filter((m) => m.status === "online").length)} hint={`of ${teamMembers.length} team members`} />
          </div>
          <div className="rounded-md border border-(--border-light) bg-(--bg-surface)">
            <div className="border-b border-(--border-light) px-4 py-3">
              <h3 className="text-sm font-semibold text-(--text-primary)">Per-agent summary</h3>
              <p className="mt-0.5 text-xs text-(--text-muted)">Preview performance summary for the current team.</p>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="border-b border-(--border-light) bg-(--bg-app) text-left text-xs font-semibold tracking-wider text-(--text-muted) uppercase">
                    <th className="px-4 py-3">Agent</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Handled Today</th>
                    <th className="px-4 py-3 text-right">Active Tasks</th>
                    <th className="px-4 py-3 text-right">Completed Tasks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-(--border-light)">
                  {reportRows.map(({ member, handled, active }) => (
                    <tr key={member.id}>
                      <td className="px-4 py-3 font-medium text-(--text-primary)">{member.name}</td>
                      <td className="px-4 py-3">
                        <StatusBadge variant={member.status === "online" ? "success" : "inactive"} label={member.status === "online" ? "Online" : "Offline"} />
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-(--text-primary)">{member.handledToday}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-(--text-muted)">{active}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-(--text-muted)">{handled}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}

      {subTab === "settings" ? (
        <div className="space-y-4">
          <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
            <h3 className="text-sm font-semibold text-(--text-primary)">Human Call settings</h3>
            <p className="mt-1 text-xs text-(--text-muted)">Configure how manual calls and team routing work. Preview only.</p>
            <div className="mt-4 space-y-4">
              <ToggleSwitch
                label="Call Center ON"
                checked={settingsDraft.enabled}
                onChange={(checked) => setSettingsDraft((prev) => ({ ...prev, enabled: checked }))}
                description="Enable the Human Call workspace for your team."
              />
              <ToggleSwitch
                label="Call recording"
                checked={settingsDraft.recordingEnabled}
                onChange={(checked) => setSettingsDraft((prev) => ({ ...prev, recordingEnabled: checked }))}
                description="Record calls for quality review (preview setting)."
              />
              <ToggleSwitch
                label="Auto send failed AI calls to Human queue"
                checked={settingsDraft.aiFailToHuman}
                onChange={(checked) => setSettingsDraft((prev) => ({ ...prev, aiFailToHuman: checked }))}
                description="When an AI auto call fails or gets no answer, create a Human Call task automatically."
              />
            </div>
          </div>

          <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
            <h3 className="text-sm font-semibold text-(--text-primary)">Work sharing (Call Team)</h3>
            <p className="mt-1 text-xs text-(--text-muted)">Select which team members receive Human Call tasks.</p>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {teamMembers.map((member) => {
                const checked = settingsDraft.selectedMemberIds.includes(member.id)
                return (
                  <label key={member.id} className="flex items-start gap-3 rounded-md border border-(--border-light) bg-(--bg-app) px-3 py-3">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleMember(member.id)}
                      className="mt-0.5 size-4 rounded border-(--border-light) accent-(--primary)"
                    />
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-(--text-primary)">{member.name}</span>
                      <span className="block text-xs text-(--text-muted)">{member.role} · <span className="tabular-nums">{member.phone}</span></span>
                    </span>
                  </label>
                )
              })}
            </div>
          </div>

          <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
            <h3 className="text-sm font-semibold text-(--text-primary)">Customer callbacks</h3>
            <p className="mt-1 text-xs text-(--text-muted)">Control how incoming callbacks are routed when customers return a missed call.</p>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-(--text-primary)">Ring time per person (seconds)</span>
                <input
                  type="number"
                  min={5}
                  max={120}
                  value={settingsDraft.ringTimeSec}
                  onChange={(e) => {
                    const next = Number(e.target.value)
                    if (Number.isNaN(next)) return
                    setSettingsDraft((prev) => ({ ...prev, ringTimeSec: Math.min(120, Math.max(5, next)) }))
                  }}
                  className="h-10 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm text-(--text-primary) outline-none transition-colors focus:border-(--primary)"
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-(--text-primary)">Max wait when everyone is busy (seconds)</span>
                <input
                  type="number"
                  min={10}
                  max={300}
                  value={settingsDraft.maxWaitSec}
                  onChange={(e) => {
                    const next = Number(e.target.value)
                    if (Number.isNaN(next)) return
                    setSettingsDraft((prev) => ({ ...prev, maxWaitSec: Math.min(300, Math.max(10, next)) }))
                  }}
                  className="h-10 w-full rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm text-(--text-primary) outline-none transition-colors focus:border-(--primary)"
                />
              </label>
            </div>

            <div className="mt-4">
              <p className="mb-1.5 block text-xs font-medium text-(--text-primary)">Other numbers (called in order)</p>
              <div className="space-y-2">
                {settingsDraft.otherNumbers.map((number) => (
                  <div key={number} className="flex items-center gap-2">
                    <div className="flex h-10 flex-1 items-center rounded-md border border-(--border-light) bg-(--bg-app) px-3 text-sm text-(--text-primary) tabular-nums">
                      {number}
                    </div>
                    <button
                      type="button"
                      onClick={() => removeOtherNumber(number)}
                      className="inline-flex h-10 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-muted) hover:bg-(--bg-surface-hover) hover:text-(--text-primary)"
                    >
                      Remove
                    </button>
                  </div>
                ))}
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    value={newOtherNumber}
                    onChange={(e) => setNewOtherNumber(e.target.value)}
                    placeholder="01XXXXXXXXX"
                    className="h-10 flex-1 rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-sm text-(--text-primary) outline-none transition-colors focus:border-(--primary)"
                  />
                  <button
                    type="button"
                    onClick={addOtherNumber}
                    className="inline-flex h-10 items-center justify-center rounded-md border border-(--border-light) bg-(--bg-surface) px-4 text-sm font-medium text-(--text-primary) hover:bg-(--bg-surface-hover)"
                  >
                    Add number
                  </button>
                </div>
              </div>
              <p className="mt-2 text-xs text-(--text-muted)">These numbers are tried in order when the main team is unavailable.</p>
            </div>
          </div>

          <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
            <h3 className="text-sm font-semibold text-(--text-primary)">Caller audio (optional)</h3>
            <p className="mt-1 text-xs text-(--text-muted)">Select mock audio file names for caller experience. No real upload.</p>
            <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
              <AudioPicker
                label="Greeting"
                fileName={settingsDraft.greetingAudioName}
                onPick={(name) => setSettingsDraft((prev) => ({ ...prev, greetingAudioName: name }))}
                onClear={() => setSettingsDraft((prev) => ({ ...prev, greetingAudioName: "" }))}
              />
              <AudioPicker
                label="Busy"
                fileName={settingsDraft.busyAudioName}
                onPick={(name) => setSettingsDraft((prev) => ({ ...prev, busyAudioName: name }))}
                onClear={() => setSettingsDraft((prev) => ({ ...prev, busyAudioName: "" }))}
              />
              <AudioPicker
                label="Nobody answered"
                fileName={settingsDraft.noAnswerAudioName}
                onPick={(name) => setSettingsDraft((prev) => ({ ...prev, noAnswerAudioName: name }))}
                onClear={() => setSettingsDraft((prev) => ({ ...prev, noAnswerAudioName: "" }))}
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleSaveSettings}
              className="inline-flex h-10 items-center rounded-md bg-(--primary) px-5 text-sm font-medium text-white transition-colors hover:bg-(--primary-hover)"
            >
              Save settings
            </button>
          </div>
        </div>
      ) : null}
    </div>
  )
}

function MetricCard({
  label,
  value,
  hint,
  valueClassName,
}: {
  label: string
  value: string
  hint: string
  valueClassName?: string
}) {
  return (
    <div className="rounded-md border border-(--border-light) bg-(--bg-surface) p-4">
      <p className="text-xs font-semibold tracking-wider text-(--text-muted) uppercase">{label}</p>
      <p className={`mt-2 text-2xl font-bold tabular-nums ${valueClassName ?? "text-(--text-primary)"}`}>{value}</p>
      <p className="mt-1 text-xs text-(--text-muted)">{hint}</p>
    </div>
  )
}

function InfoField({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <p className="text-xs font-medium tracking-wide text-(--text-muted) uppercase">{label}</p>
      <p className={`mt-1 text-sm text-(--text-primary) ${mono ? "tabular-nums" : ""}`}>{value}</p>
    </div>
  )
}

function ActionButton({
  label,
  onClick,
  tone = "default",
}: {
  label: string
  onClick: () => void
  tone?: "default" | "primary"
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex h-9 items-center rounded-md border px-3 text-sm font-medium transition-colors ${
        tone === "primary"
          ? "border-(--primary) bg-(--primary-soft) text-(--primary) hover:bg-(--primary-soft)"
          : "border-(--border-light) bg-(--bg-surface) text-(--text-primary) hover:bg-(--bg-surface-hover)"
      }`}
    >
      {label}
    </button>
  )
}

function AudioPicker({
  label,
  fileName,
  onPick,
  onClear,
}: {
  label: string
  fileName: string
  onPick: (name: string) => void
  onClear: () => void
}) {
  const mockName = `${label.toLowerCase().replace(/\s+/g, "-")}-preview.mp3`
  return (
    <div className="rounded-md border border-(--border-light) bg-(--bg-app) p-3">
      <p className="text-xs font-medium text-(--text-primary)">{label}</p>
      <p className="mt-2 truncate text-sm text-(--text-primary)">{fileName || "No audio selected"}</p>
      <p className="mt-1 text-xs text-(--text-muted)">MP3/WAV preview only. No file upload.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => onPick(mockName)}
          className="inline-flex h-8 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-primary) hover:bg-(--bg-surface-hover)"
        >
          Choose mock audio
        </button>
        {fileName ? (
          <button
            type="button"
            onClick={onClear}
            className="inline-flex h-8 items-center rounded-md border border-(--border-light) bg-(--bg-surface) px-3 text-xs font-medium text-(--text-muted) hover:bg-(--bg-surface-hover)"
          >
            Remove
          </button>
        ) : null}
      </div>
    </div>
  )
}
