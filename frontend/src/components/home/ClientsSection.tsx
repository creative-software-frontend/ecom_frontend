import { motion } from "motion/react"

import type { HomeClientsConfig } from "@/data/homeConfig"
import ClientMark from "./ClientMark"
import HomeBadge from "./HomeBadge"
import { Reveal } from "./MotionReveal"
import SectionShell from "./SectionShell"

type ClientsSectionProps = {
  config: HomeClientsConfig
}

export default function ClientsSection({ config }: ClientsSectionProps) {
  // Seamless loop-এর জন্য আইটেমগুলোর ডুপ্লিকেট সেট তৈরি
  const clientList = [...config.items, ...config.items, ...config.items]

  return (
    <SectionShell id={config.id} className="bg-white">
      <div className="py-16 sm:py-20 lg:py-24">
        <Reveal className="mx-auto max-w-2xl text-center">
          <HomeBadge>{config.badge}</HomeBadge>
          <h2 className="mt-6 text-3xl leading-tight font-semibold tracking-tight text-(--home-text-primary) sm:text-4xl lg:text-5xl">
            {config.title}
          </h2>
          <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-(--home-text-muted)">
            {config.subtitle}
          </p>
        </Reveal>

        {/* Infinite Marquee Track with soft gradient edge mask */}
        <div className="relative mt-12 w-full overflow-hidden mask-[linear-gradient(to_right,transparent,black_10%,black_90%,transparent)]">
          <motion.div
            className="flex w-max items-center gap-6 py-2"
            animate={{ x: ["0%", "-50%"] }}
            transition={{
              ease: "linear",
              duration: 30,
              repeat: Infinity,
            }}
          >
            {/* ২ বার সম্পূর্ণ লিস্ট রেন্ডার করায় ০% থেকে -৫০% এ কোনো ল্যাগ বা জাম্প ছাড়া অনন্তকাল ঘুরবে */}
            {[...clientList, ...clientList].map((client, index) => (
              <div
                key={`${client.id}-${index}`}
                className="group flex shrink-0 items-center gap-3.5 rounded-2xl border border-slate-200/80 bg-white px-7 py-4.5 shadow-xs transition-all duration-300 hover:-translate-y-0.5 hover:border-(--home-primary)/50 hover:bg-(--home-surface-soft) hover:shadow-md"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-500 transition-colors duration-300 group-hover:bg-(--home-primary-soft) group-hover:text-(--home-primary)">
                  <ClientMark shape={client.shape} className="size-5.5" />
                </span>
                <div className="flex flex-col">
                  <span className="text-sm font-semibold tracking-tight text-(--home-text-primary) transition-colors group-hover:text-(--home-primary)">
                    {client.name}
                  </span>
                  <span className="text-xs tracking-wider text-(--home-text-muted) uppercase">
                    {client.caption}
                  </span>
                </div>
              </div>
            ))}
          </motion.div>
        </div>
      </div>
    </SectionShell>
  )
}
