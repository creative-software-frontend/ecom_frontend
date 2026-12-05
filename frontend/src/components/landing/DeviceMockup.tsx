type DeviceMockupProps = {
  variant: string
}

function BrowserBody({ variant }: { variant: string }) {
  if (variant === "commerce") {
    return (
      <div className="grid grid-cols-3 gap-1">
        {Array.from({ length: 6 }).map((_, index) => (
          <div key={index} className="rounded-[3px] bg-slate-100 p-1">
            <div
              className={`h-3 rounded-xs ${
                index % 3 === 0
                  ? "bg-[var(--landing-primary)]/25"
                  : "bg-slate-200"
              }`}
            />
            <div className="mt-1 h-0.5 w-2/3 rounded-full bg-slate-300" />
          </div>
        ))}
      </div>
    )
  }

  if (variant === "education") {
    return (
      <div className="space-y-1">
        {[0, 1, 2, 3].map((row) => (
          <div key={row} className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-(--landing-primary)/20" />
            <span className="h-1 flex-1 rounded-full bg-slate-200" />
            <span className="h-1 w-5 rounded-full bg-slate-300" />
          </div>
        ))}
      </div>
    )
  }

  if (variant === "crm") {
    return (
      <div className="flex items-center gap-2">
        <div className="relative size-10 rounded-full border-4 border-(--landing-primary)/20 border-t-(--landing-primary)" />
        <div className="flex-1 space-y-1">
          <div className="h-1 w-full rounded-full bg-slate-200" />
          <div className="h-1 w-3/4 rounded-full bg-slate-200" />
          <div className="h-1 w-1/2 rounded-full bg-(--landing-primary)/40" />
        </div>
      </div>
    )
  }

  if (variant === "automation") {
    return (
      <div className="flex items-center justify-between gap-1">
        {[0, 1, 2].map((node) => (
          <div key={node} className="flex flex-1 items-center gap-1">
            <span className="size-3 rounded-md bg-(--landing-primary)/25" />
            {node < 2 ? (
              <span className="h-px flex-1 bg-slate-300" />
            ) : (
              <span className="h-1 flex-1 rounded-full bg-slate-200" />
            )}
          </div>
        ))}
      </div>
    )
  }

  return (
    <div className="flex h-12 items-end gap-1">
      {[35, 58, 44, 72, 52, 84, 66, 92].map((height, index) => (
        <span
          key={index}
          className="flex-1 rounded-t-xs bg-(--landing-primary)/70"
          style={{ height: `${height}%` }}
        />
      ))}
    </div>
  )
}

/**
 * Pure CSS dual-device thumbnail used by every work card. No screenshots, no
 * external images — the browser + phone composition is generated from config
 * variant ids.
 */
export default function DeviceMockup({ variant }: DeviceMockupProps) {
  return (
    <div className="relative h-44 overflow-hidden rounded-xl bg-linear-to-br from-(--landing-primary-soft) via-white to-(--landing-surface-soft)">
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,var(--landing-primary-soft),transparent_60%)]"
      />

      <div className="absolute left-4 top-5 w-[74%] overflow-hidden rounded-lg border border-slate-200 bg-white shadow-[0_16px_30px_-22px_rgba(15,23,42,0.5)]">
        <div className="flex items-center gap-1 border-b border-slate-100 bg-white px-2 py-1.5">
          <span className="size-1 rounded-full bg-slate-300" />
          <span className="size-1 rounded-full bg-slate-300" />
          <span className="size-1 rounded-full bg-slate-300" />
          <span className="ml-1 h-1 w-10 rounded-full bg-slate-200" />
        </div>
        <div className="flex">
          <div className="hidden w-5 space-y-1 border-r border-slate-100 p-1.5 sm:block">
            <span className="block h-1 rounded-full bg-(--landing-primary)/40" />
            <span className="block h-1 rounded-full bg-slate-200" />
            <span className="block h-1 rounded-full bg-slate-200" />
            <span className="block h-1 rounded-full bg-slate-200" />
          </div>
          <div className="flex-1 p-2">
            <BrowserBody variant={variant} />
          </div>
        </div>
      </div>

      <div className="absolute bottom-4 right-3 h-30.5 w-14.5 overflow-hidden rounded-[14px] border-[3px] border-slate-900 bg-white shadow-[0_18px_30px_-18px_rgba(15,23,42,0.55)]">
        <div className="mx-auto mt-1 h-1 w-6 rounded-full bg-slate-900" />
        <div className="p-1.5">
          <div className="rounded-md bg-(--landing-primary)/10 p-1.5">
            <div className="h-1 w-2/3 rounded-full bg-(--landing-primary)/50" />
            <div className="mt-1 h-1 w-1/2 rounded-full bg-(--landing-primary)/25" />
          </div>
          <div className="mt-1.5 space-y-1">
            <div className="h-1 rounded-full bg-slate-200" />
            <div className="h-1 w-4/5 rounded-full bg-slate-200" />
            <div className="h-1 w-3/5 rounded-full bg-slate-200" />
          </div>
          <div className="mt-2 flex gap-1">
            <span className="h-4 flex-1 rounded bg-(--landing-primary)/15" />
            <span className="h-4 flex-1 rounded bg-slate-100" />
          </div>
        </div>
      </div>
    </div>
  )
}
