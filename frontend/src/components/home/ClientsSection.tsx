import type { HomeClientsConfig } from "@/data/homeConfig"
import ClientMark from "./ClientMark"
import HomeBadge from "./HomeBadge"
import SectionShell from "./SectionShell"

type ClientsSectionProps = {
  config: HomeClientsConfig
}

export default function ClientsSection({ config }: ClientsSectionProps) {
  return (
    <SectionShell id={config.id} className="bg-white">
      <div className="py-16 sm:py-20 lg:py-24">
        <div className="mx-auto max-w-2xl text-center">
          <HomeBadge>{config.badge}</HomeBadge>
          <h2 className="mt-6 text-3xl font-semibold leading-tight tracking-tight text-(--home-text-primary) sm:text-4xl lg:text-5xl">
            {config.title}
          </h2>
          <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-(--home-text-muted)">
            {config.subtitle}
          </p>
        </div>

        <div className="mt-10 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-slate-200/80 bg-slate-200/80 sm:grid-cols-3 lg:grid-cols-5">
          {config.items.map((client) => (
            <div
              key={client.id}
              className="group flex flex-col items-center justify-center gap-2 bg-white px-4 py-8 transition-colors duration-300 hover:bg-(--home-surface-soft)"
            >
              <span className="text-slate-400 transition-colors duration-300 group-hover:text-(--home-primary)">
                <ClientMark shape={client.shape} className="size-7" />
              </span>
              <span className="text-sm font-semibold tracking-tight text-(--home-text-primary)">
                {client.name}
              </span>
              <span className="text-xs uppercase tracking-wide text-(--home-text-muted)">
                {client.caption}
              </span>
            </div>
          ))}
        </div>
      </div>
    </SectionShell>
  )
}
