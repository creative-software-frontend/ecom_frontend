import { ArrowUpRight } from "lucide-react"

import type { HomeBlogConfig } from "@/data/homeConfig"
import HomeAction from "./HomeAction"
import HomeBadge from "./HomeBadge"
import { Reveal, StaggerGrid, StaggerItem } from "./MotionReveal"
import SectionShell from "./SectionShell"

type BlogSectionProps = {
  config: HomeBlogConfig
}

export default function BlogSection({ config }: BlogSectionProps) {
  return (
    <SectionShell id={config.id} className="bg-white">
      <div className="py-16 sm:py-20 lg:py-24">
        <Reveal className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-xl">
            <HomeBadge>{config.badge}</HomeBadge>
            <h2 className="mt-6 text-3xl leading-tight font-semibold tracking-tight text-(--home-text-primary) sm:text-4xl lg:text-5xl">
              {config.title}
            </h2>
            <p className="mt-5 text-base leading-relaxed text-(--home-text-muted)">
              {config.subtitle}
            </p>
          </div>
          <HomeAction
            href={config.cta.href}
            className="inline-flex shrink-0 items-center gap-2 self-start rounded-full border border-slate-200 bg-white px-6 py-3 text-sm font-semibold text-(--home-text-primary) transition-colors hover:border-(--home-primary) hover:text-(--home-primary) lg:self-auto"
          >
            {config.cta.label}
            <ArrowUpRight className="size-4" aria-hidden="true" />
          </HomeAction>
        </Reveal>

        <StaggerGrid className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {config.posts.map((post, index) => (
            <StaggerItem
              key={post.id}
              lift={4}
              className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200/70 bg-white transition-all duration-300 hover:border-(--home-primary)/40 hover:shadow-[0_30px_60px_-42px_rgba(15,23,42,0.55)]"
            >
              <HomeAction href={post.href} className="flex h-full flex-col">
                <div
                  className="relative flex h-44 items-center justify-center overflow-hidden"
                  style={{
                    backgroundImage: `linear-gradient(135deg, ${post.coverFrom}, ${post.coverTo})`,
                  }}
                >
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.12)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.12)_1px,transparent_1px)] bg-size-[36px_36px] opacity-40"
                  />
                  <div
                    aria-hidden="true"
                    className={`absolute -top-10 -right-10 size-36 rounded-full border border-white/20 transition-transform duration-500 group-hover:scale-110 ${
                      index % 2 === 0 ? "" : "rotate-45"
                    }`}
                  />
                  <div
                    aria-hidden="true"
                    className="absolute -bottom-12 -left-8 size-40 rounded-full border border-white/15"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute top-12 right-10 size-20 rotate-12 rounded-2xl border border-white/25"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute top-8 left-8 grid grid-cols-4 gap-1.5 opacity-60"
                  >
                    {Array.from({ length: 16 }).map((_, dotIndex) => (
                      <span
                        key={dotIndex}
                        className="size-1 rounded-full bg-white/80"
                      />
                    ))}
                  </div>

                  <span className="relative z-10 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold tracking-wide text-white uppercase backdrop-blur">
                    {post.category}
                  </span>
                </div>

                <div className="flex flex-1 flex-col p-6">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-(--home-text-muted)">
                    <span className="font-semibold text-(--home-primary)">
                      {post.category}
                    </span>
                    <span aria-hidden="true">•</span>
                    <span>{post.date}</span>
                    <span aria-hidden="true">•</span>
                    <span>{post.readTime}</span>
                  </div>

                  <h3 className="mt-3 text-lg leading-snug font-semibold tracking-tight text-(--home-text-primary) transition-colors group-hover:text-(--home-primary)">
                    {post.title}
                  </h3>
                  <p className="mt-2 flex-1 text-sm leading-relaxed text-(--home-text-muted)">
                    {post.excerpt}
                  </p>

                  <div className="mt-5 flex items-center justify-between">
                    <span className="text-sm font-medium text-(--home-primary)">
                      {post.readTime}
                    </span>
                    <span
                      className="inline-flex size-8 items-center justify-center rounded-full bg-(--home-surface-soft) text-(--home-text-primary) transition-colors group-hover:bg-(--home-primary) group-hover:text-white"
                      aria-hidden="true"
                    >
                      <ArrowUpRight className="size-4" />
                    </span>
                  </div>
                </div>
              </HomeAction>
            </StaggerItem>
          ))}
        </StaggerGrid>
      </div>
    </SectionShell>
  )
}
