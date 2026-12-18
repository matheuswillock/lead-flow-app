"use client"

import { useEffect, useState } from "react"
import Image from "next/image"
import type { LucideIcon } from "lucide-react"
import { Calculator, Clock, MessageCircle, Columns3, FolderHeart, Mail, PhoneCall, Users, Workflow, Contact } from "lucide-react"
import { LandingFooter } from "@/components/landing/LandingFooter"
import { Badge } from "@/components/reui/badge"
import { Separator } from "@/components/reui/separator"
import { cn } from "@/lib/utils"
import { useProposal } from "../context/ProposalHook"
import type { ProposalDeliverable } from "../context/ProposalTypes"

const CTA_LABEL = "Quero fazer parte do Corretor Studio"

const DELIVERABLE_ICONS: LucideIcon[] = [Mail, PhoneCall]

const STEPS = [
  {
    title: "Base segmentada",
    text: "Selecionamos empresas PME de porte 1 e 2 para as campanhas e para a prospecção.",
  },
  {
    title: "E-mail marketing diário",
    text: "2 mil e-mails por dia apresentam a sua oferta e captam quem demonstra interesse.",
  },
  {
    title: "SDR qualifica e agenda",
    text: "O SDR faz o contato, entende a necessidade da empresa e marca a reunião na sua agenda.",
  },
  {
    title: "Você fecha",
    text: "O lead chega ao seu CRM no Corretor Studio. Você conduz a reunião e fecha.",
  },
] as const

const MODULES: { title: string; text: string; icon: LucideIcon }[] = [
  { title: "CRM", text: "Leads e contatos em um só lugar, com responsável e etapa de cada negociação.", icon: Contact },
  { title: "Kanban", text: "Arraste cada lead pelas etapas e veja o que precisa de ação hoje.", icon: Columns3 },
  {
    title: "Pipeline",
    text: "O funil completo, etapa por etapa, para acompanhar o que está perto de fechar.",
    icon: Workflow,
  },
  { title: "Simulador de planos", text: "Monte simulações de planos PME durante o atendimento.", icon: Calculator },
  {
    title: "Gestão de carteira",
    text: "Acompanhe os clientes ativos e as renovações da sua carteira.",
    icon: FolderHeart,
  },
]

const TEAM_ROLES = ["Gerentes", "SDRs", "Closers", "Back-office"] as const

const SECTION = "py-20 md:py-28"
const WRAP = "mx-auto w-full max-w-7xl px-4 sm:px-8 lg:px-10"
const H2 = "text-balance text-3xl font-extrabold leading-tight tracking-[-0.03em] text-landing-ink md:text-5xl"
const CTA_CLASS =
  "landing-primary-cta inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-6 py-3 text-center text-base font-semibold text-balance transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-reduce:transition-none motion-reduce:hover:translate-y-0"

function formatBRL(cents: number): string {
  const fractionDigits = cents % 100 === 0 ? 0 : 2
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(cents / 100)
}

function WhatsAppCta({ href, className }: { href: string; className?: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${CTA_LABEL} (abre o WhatsApp)`}
      className={cn(CTA_CLASS, className)}
    >
      <MessageCircle className="size-5 shrink-0" aria-hidden />
      {CTA_LABEL}
    </a>
  )
}

function Emphasis({ children }: { children: string }) {
  return <em className="not-italic text-primary">{children}</em>
}

function ProposalHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur-md">
      <div className={cn(WRAP, "flex h-16 items-center justify-between gap-4")}>
        <div className="flex min-h-11 items-center gap-2.5">
          <Image src="/corretor-studio-icon.svg" alt="" width={34} height={34} className="size-8 rounded-full" />
          <span className="text-lg font-bold tracking-tight text-landing-ink">Corretor Studio</span>
        </div>
        <p className="text-sm font-medium text-landing-body">Proposta exclusiva</p>
      </div>
    </header>
  )
}

function formatRemainingTime(expiresAtIso: string, nowMs: number): string {
  const diffMs = Math.max(0, new Date(expiresAtIso).getTime() - nowMs)
  const totalMinutes = Math.floor(diffMs / 60_000)
  const days = Math.floor(totalMinutes / (60 * 24))
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60)
  const minutes = totalMinutes % 60
  if (days > 0) return `${days}d ${hours}h ${minutes}min`
  if (hours > 0) return `${hours}h ${minutes}min`
  return `${minutes}min`
}

function ProposalCountdownBadge({ expiresAt }: { expiresAt: string }) {
  const [nowMs, setNowMs] = useState<number | null>(null)

  useEffect(() => {
    setNowMs(Date.now())
    const interval = setInterval(() => setNowMs(Date.now()), 60_000)
    return () => clearInterval(interval)
  }, [])

  if (nowMs === null) return null

  return (
    <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-primary/30 bg-accent px-3.5 py-1.5 text-sm font-semibold text-landing-ink">
      <Clock className="size-4 text-[var(--landing-cta-bg)]" aria-hidden />
      <span>Proposta válida por {formatRemainingTime(expiresAt, nowMs)}</span>
    </div>
  )
}

function HeroSummary() {
  const { investment, inclusions, productName } = useProposal()

  return (
    <aside aria-label="Resumo do investimento" className="landing-surface-card rounded-3xl p-6 sm:p-8">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="outline" className="rounded-full border-primary/30 bg-accent px-3 py-1 text-sm font-semibold text-landing-ink">
          Plano de {investment.termMonths} meses
        </Badge>
        {productName ? (
          <Badge variant="outline" className="rounded-full border-border bg-card px-3 py-1 text-sm font-medium text-landing-body">
            {productName}
          </Badge>
        ) : null}
      </div>
      <dl className="mt-6 flex flex-col gap-4">
        {investment.lines.map((line) => (
          <div key={line.label} className="flex items-baseline justify-between gap-4">
            <dt className="text-base text-landing-body">{line.label}</dt>
            <dd className="whitespace-nowrap text-xl font-bold tabular-nums text-landing-ink">
              {formatBRL(line.totalCents)}
            </dd>
          </div>
        ))}
        {inclusions.map((item) => (
          <div key={item} className="flex items-baseline justify-between gap-4">
            <dt className="text-base text-landing-body">{item}</dt>
            <dd className="whitespace-nowrap text-base font-semibold text-landing-ink">Incluso</dd>
          </div>
        ))}
      </dl>
      <Separator className="my-6" />
      <div className="flex items-baseline justify-between gap-4">
        <p className="text-base font-semibold text-landing-ink">Total</p>
        <p className="whitespace-nowrap text-3xl font-extrabold tracking-[-0.03em] tabular-nums text-landing-ink">
          {formatBRL(investment.totalCents)}
        </p>
      </div>
      <p className="mt-3 text-sm text-landing-body">
        {investment.installments > 1
          ? `ou ${investment.installments}x de ${formatBRL(investment.installmentCents)} sem juros no cartão`
          : "pagamento à vista no cartão ou PIX"}
      </p>
    </aside>
  )
}

function Hero() {
  const { recipientsLabel, whatsappUrl, expiresAt } = useProposal()

  return (
    <section className="landing-hero pt-14 pb-20 md:pt-20 md:pb-28">
      <div className={cn(WRAP, "grid items-center gap-12 lg:grid-cols-[1.1fr_0.9fr]")}>
        <div>
          <p className="text-sm font-semibold text-[var(--landing-cta-bg)]">Proposta comercial · {recipientsLabel}</p>
          {expiresAt ? <ProposalCountdownBadge expiresAt={expiresAt} /> : null}
          <h1 className="mt-4 max-w-3xl text-balance text-[clamp(2.25rem,5vw,4.25rem)] font-extrabold leading-[1.02] tracking-[-0.03em] text-landing-ink">
            Leads PME na sua agenda e a operação inteira no <Emphasis>Corretor Studio</Emphasis>
          </h1>
          <p className="mt-6 max-w-xl text-pretty text-lg leading-8 text-landing-body md:text-xl">
            Prospecção ativa por e-mail marketing e SDR dedicado para empresas PME de porte 1 e 2. Cada lead entra
            direto no seu CRM.
          </p>
          <WhatsAppCta href={whatsappUrl} className="mt-8 w-full sm:w-auto" />
        </div>
        <HeroSummary />
      </div>
    </section>
  )
}

function DeliverableCard({ deliverable, index }: { deliverable: ProposalDeliverable; index: number }) {
  const Icon = DELIVERABLE_ICONS[index] ?? Mail

  return (
    <article className="landing-surface-card flex flex-col rounded-3xl p-6 sm:p-8 lg:p-10">
      <div className="flex items-center gap-3">
        <span className="inline-flex size-11 items-center justify-center rounded-xl bg-accent text-[var(--landing-cta-bg)]">
          <Icon className="size-5" aria-hidden />
        </span>
        <h3 className="text-xl font-bold tracking-[-0.02em] text-landing-ink">{deliverable.title}</h3>
      </div>
      <p className="mt-8 text-3xl font-extrabold leading-tight tracking-[-0.03em] text-landing-ink md:text-4xl">
        {deliverable.volume}
      </p>
      <p className="mt-3 text-base leading-7 text-landing-body">{deliverable.description}</p>
      <p className="mt-auto pt-8 text-base text-landing-body">
        <span className="font-semibold text-landing-ink">Estimativa:</span> {deliverable.estimate}.
      </p>
    </article>
  )
}

function Deliverables() {
  const { deliverables } = useProposal()

  return (
    <section className={SECTION} aria-labelledby="entregas-titulo">
      <div className={WRAP}>
        <h2 id="entregas-titulo" className={cn(H2, "max-w-3xl")}>
          Duas frentes de prospecção no <Emphasis>mesmo público</Emphasis>
        </h2>
        <div className="mt-12 grid gap-4 md:grid-cols-2">
          {deliverables.map((deliverable, index) => (
            <DeliverableCard key={deliverable.title} deliverable={deliverable} index={index} />
          ))}
        </div>
        <p className="mt-6 max-w-[65ch] text-sm leading-6 text-landing-muted">
          Os números são estimativas de entrega. O volume varia conforme a base trabalhada e o momento do mercado e
          não representa garantia de resultado.
        </p>
      </div>
    </section>
  )
}

function HowItWorks() {
  return (
    <section className={cn(SECTION, "bg-surface-2")} aria-labelledby="como-titulo">
      <div className={WRAP}>
        <h2 id="como-titulo" className={cn(H2, "max-w-3xl")}>
          Do primeiro contato à <Emphasis>reunião</Emphasis>
        </h2>
        <ol className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((step, index) => {
            const isLast = index === STEPS.length - 1
            return (
              <li
                key={step.title}
                className={cn(
                  "flex flex-col rounded-3xl border p-6",
                  isLast ? "border-transparent bg-landing-ink" : "border-border bg-card",
                )}
              >
                <span
                  className={cn(
                    "inline-flex size-11 items-center justify-center rounded-full text-base font-bold",
                    isLast ? "bg-card text-landing-ink" : "bg-accent text-landing-ink",
                  )}
                >
                  {index + 1}
                </span>
                <h3
                  className={cn(
                    "mt-6 text-lg font-bold tracking-[-0.02em]",
                    isLast ? "text-landing-invert" : "text-landing-ink",
                  )}
                >
                  {step.title}
                </h3>
                <p className={cn("mt-2 text-base leading-7", isLast ? "text-landing-invert" : "text-landing-body")}>
                  {step.text}
                </p>
              </li>
            )
          })}
        </ol>
      </div>
    </section>
  )
}

function Platform() {
  return (
    <section className={SECTION} aria-labelledby="plataforma-titulo">
      <div className={WRAP}>
        <h2 id="plataforma-titulo" className={cn(H2, "max-w-3xl")}>
          Tudo dentro do <Emphasis>Corretor Studio</Emphasis>
        </h2>
        <p className="mt-6 max-w-xl text-lg leading-8 text-landing-body">
          Os leads da campanha chegam numa operação pronta para converter.
        </p>
        <figure className="mt-12 overflow-hidden rounded-[20px] border border-border bg-card shadow-[0_40px_90px_-30px_color-mix(in_oklab,var(--landing-ink)_40%,transparent)]">
          <div className="landing-window-bar" aria-hidden>
            <span />
            <span />
            <span />
            <p>Corretor Studio · Kanban</p>
          </div>
          <Image
            src="/images/landing/crm-kanban.webp"
            alt="Kanban do Corretor Studio com leads distribuídos pelas etapas do funil"
            width={1522}
            height={640}
            sizes="(max-width: 1280px) 92vw, 1200px"
            className="h-auto w-full"
          />
        </figure>
      </div>
      <div className={cn(WRAP, "mt-12 grid gap-12 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16")}>
        <div>
          <div className="rounded-3xl bg-landing-ink p-6 sm:p-8">
            <div className="flex items-center gap-3">
              <span className="inline-flex size-11 items-center justify-center rounded-xl bg-card text-landing-ink">
                <Users className="size-5" aria-hidden />
              </span>
              <h3 className="text-xl font-bold tracking-[-0.02em] text-landing-invert">Seu time com acessos próprios</h3>
            </div>
            <p className="mt-4 text-base leading-7 text-landing-invert">
              Cadastre colaboradores e defina o papel de cada um.
            </p>
            <ul className="mt-5 flex flex-wrap gap-2" aria-label="Papéis disponíveis">
              {TEAM_ROLES.map((role) => (
                <li key={role}>
                  <Badge
                    variant="outline"
                    className="rounded-full border-landing-panel-border px-3 py-1 text-sm font-medium text-landing-invert"
                  >
                    {role}
                  </Badge>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <ul className="flex flex-col">
          {MODULES.map((module, index) => (
            <li key={module.title}>
              {index > 0 && <Separator />}
              <div className="flex gap-5 py-6">
                <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent text-[var(--landing-cta-bg)]">
                  <module.icon className="size-5" aria-hidden />
                </span>
                <div>
                  <h3 className="text-xl font-bold tracking-[-0.02em] text-landing-ink">{module.title}</h3>
                  <p className="mt-1.5 text-base leading-7 text-landing-body">{module.text}</p>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

function Investment() {
  const { investment, inclusions } = useProposal()

  return (
    <section id="investimento" className={cn(SECTION, "bg-surface-2")} aria-labelledby="investimento-titulo">
      <div className={WRAP}>
        <h2 id="investimento-titulo" className={H2}>
          Investimento para <Emphasis>{`${investment.termMonths} meses`}</Emphasis>
        </h2>
        <div className="mt-12 grid gap-4 lg:grid-cols-[1.2fr_1fr_1fr]">
          <div className="rounded-3xl border border-border bg-card p-6 sm:p-8">
            <h3 className="text-xl font-bold tracking-[-0.02em] text-landing-ink">Composição</h3>
            <dl className="mt-6 flex flex-col">
              {investment.lines.map((line) => (
                <div key={line.label} className="flex items-baseline justify-between gap-4 border-b border-border py-4">
                  <dt className="text-base text-landing-body">
                    {line.label} <span className="whitespace-nowrap">({investment.termMonths} meses)</span>
                  </dt>
                  <dd className="whitespace-nowrap text-lg font-semibold tabular-nums text-landing-ink">
                    {formatBRL(line.totalCents)}
                  </dd>
                </div>
              ))}
              {inclusions.map((item) => (
                <div key={item} className="flex items-baseline justify-between gap-4 border-b border-border py-4">
                  <dt className="text-base text-landing-body">{item}</dt>
                  <dd className="whitespace-nowrap text-lg font-semibold text-landing-ink">Incluso</dd>
                </div>
              ))}
              <div className="flex items-baseline justify-between gap-4 pt-5">
                <dt className="text-base font-semibold text-landing-ink">Total</dt>
                <dd className="whitespace-nowrap text-2xl font-extrabold tabular-nums text-[var(--landing-cta-bg)]">
                  {formatBRL(investment.totalCents)}
                </dd>
              </div>
            </dl>
          </div>

          <div className="flex flex-col rounded-3xl border border-border bg-card p-6 sm:p-8">
            <h3 className="text-xl font-bold tracking-[-0.02em] text-landing-ink">Mensal</h3>
            <p className="mt-8 text-landing-ink">
              <span className="text-4xl font-extrabold tracking-[-0.03em] tabular-nums">
                {formatBRL(investment.monthlyCents)}
              </span>
              <span className="text-lg text-landing-body">/mês</span>
            </p>
            {investment.lines.length > 0 ? (
              <p className="mt-4 text-base leading-7 text-landing-body">
                {investment.termMonths} parcelas:{" "}
                {investment.lines
                  .map((line) => `${formatBRL(line.monthlyCents)} de ${line.label.toLowerCase()}`)
                  .join(" e ")}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col rounded-3xl bg-landing-ink p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-xl font-bold tracking-[-0.02em] text-landing-invert">Cartão de crédito</h3>
              <Badge
                variant="outline"
                className="rounded-full border-landing-panel-border px-3 py-1 text-sm font-semibold text-landing-invert"
              >
                Sem juros
              </Badge>
            </div>
            <p className="mt-8 text-4xl font-extrabold tracking-[-0.03em] tabular-nums text-landing-invert">
              {investment.installments > 1
                ? `${investment.installments}x de ${formatBRL(investment.installmentCents)}`
                : formatBRL(investment.totalCents)}
            </p>
            <p className="mt-4 text-base leading-7 text-landing-invert">
              {investment.installments > 1
                ? `sem juros, total de ${formatBRL(investment.totalCents)}`
                : "à vista no cartão de crédito ou PIX"}
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}

function FinalCta() {
  const { whatsappUrl } = useProposal()

  return (
    <section className="py-16 md:py-20" aria-labelledby="cta-titulo">
      <div className={WRAP}>
        <div className="rounded-[28px] bg-landing-ink px-6 py-14 text-center sm:px-12 md:py-20">
          <div className="mx-auto max-w-3xl">
            <h2 id="cta-titulo" className="text-balance text-3xl font-extrabold leading-tight tracking-[-0.03em] text-landing-invert md:text-5xl">
              Pronto para colocar sua prospecção PME para <Emphasis>rodar</Emphasis>?
            </h2>
            <p className="mx-auto mt-5 max-w-xl text-pretty text-lg leading-8 text-landing-invert">
              Fale com a nossa equipe no WhatsApp e comece pelo Corretor Studio.
            </p>
            <WhatsAppCta href={whatsappUrl} className="mt-8 w-full sm:w-auto" />
          </div>
        </div>
      </div>
    </section>
  )
}

export function ProposalContainer() {
  return (
    <div className="landing-page min-h-dvh bg-background">
      <ProposalHeader />
      <main>
        <Hero />
        <Deliverables />
        <HowItWorks />
        <Platform />
        <Investment />
        <FinalCta />
      </main>
      <LandingFooter />
    </div>
  )
}
