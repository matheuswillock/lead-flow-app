"use client"

import Image from "next/image"
import { ClockAlert, MessageCircle } from "lucide-react"
import { LandingFooter } from "@/components/landing/LandingFooter"
import { cn } from "@/lib/utils"
import { useExpiredProposal } from "../context/ExpiredProposalHook"

const WRAP = "mx-auto w-full max-w-7xl px-4 sm:px-8 lg:px-10"
const CTA_CLASS =
  "landing-primary-cta inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-6 py-3 text-center text-base font-semibold text-balance transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-reduce:transition-none motion-reduce:hover:translate-y-0"

export function ExpiredProposalContainer() {
  const { whatsappUrl } = useExpiredProposal()
  return (
    <div className="landing-page flex min-h-dvh flex-col bg-background">
      <header className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur-md">
        <div className={cn(WRAP, "flex h-16 items-center justify-between gap-4")}>
          <div className="flex min-h-11 items-center gap-2.5">
            <Image src="/corretor-studio-icon.svg" alt="" width={34} height={34} className="size-8 rounded-full" />
            <span className="text-lg font-bold tracking-tight text-landing-ink">Corretor Studio</span>
          </div>
          <p className="text-sm font-medium text-landing-body">Proposta comercial</p>
        </div>
      </header>

      <main className="flex flex-1 items-center py-20 md:py-28">
        <div className={WRAP}>
          <div className="landing-surface-card mx-auto max-w-2xl rounded-3xl p-8 text-center sm:p-12">
            <span className="mx-auto inline-flex size-14 items-center justify-center rounded-2xl bg-accent text-[var(--landing-cta-bg)]">
              <ClockAlert className="size-7" aria-hidden />
            </span>
            <h1 className="mt-6 text-balance text-3xl font-extrabold leading-tight tracking-[-0.03em] text-landing-ink md:text-4xl">
              Esta proposta comercial <em className="not-italic text-primary">venceu</em>
            </h1>
            <p className="mx-auto mt-4 max-w-lg text-pretty text-base leading-7 text-landing-body md:text-lg">
              O prazo de validade desta proposta foi encerrado. Fale com a nossa equipe no WhatsApp para revisar os
              valores e atualizar a condição para a sua operação.
            </p>
            <div className="mt-8 flex justify-center">
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(CTA_CLASS, "w-full sm:w-auto")}
              >
                <MessageCircle className="size-5 shrink-0" aria-hidden />
                Conversar no WhatsApp sobre a proposta
              </a>
            </div>
          </div>
        </div>
      </main>

      <LandingFooter />
    </div>
  )
}
