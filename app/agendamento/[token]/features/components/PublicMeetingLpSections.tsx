"use client";

import {
  CalendarCheck,
  CheckCircle2,
  FileText,
  GraduationCap,
  LineChart,
  Receipt,
  Search,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  UserPlus,
} from "lucide-react";
import type { PublicScheduleShareData } from "../services/IPublicScheduleShareService";
import { PublicMeetingCalendarCard } from "./PublicMeetingCalendarCard";

const HEALTH_OPERATORS = [
  { name: "Omint", logo: "/landing-templates/alvora/assets/operators/omint.svg" },
  { name: "SulAmérica", logo: "/operadoras/sulamerica.svg" },
  { name: "Hapvida", logo: "/operadoras/hapvida.svg" },
  { name: "NotreDame Intermédica", logo: "/operadoras/notredame.svg" },
  { name: "Alice", logo: "/operadoras/alice.svg" },
  { name: "Amil", logo: "/operadoras/amil.svg" },
  { name: "Bradesco Saúde", logo: "/operadoras/bradesco.svg" },
  { name: "Porto Seguro", logo: "/operadoras/porto-seguro.svg" },
] as const;

const WORKFLOW_STEPS = [
  {
    number: "01",
    title: "Diagnóstico",
    description:
      "Uma conversa objetiva para entender seu plano atual, suas vidas e o que você realmente usa.",
    icon: Search,
  },
  {
    number: "02",
    title: "Estudo personalizado",
    description:
      "Cruzamos operadoras, redes e regras de contratação para o seu perfil e o seu CNPJ.",
    icon: FileText,
  },
  {
    number: "03",
    title: "Proposta ideal",
    description:
      "Você recebe a recomendação pronta para decidir, com o custo e a rede lado a lado.",
    icon: CheckCircle2,
  },
] as const;

const SERVICES_FOR_YOU = [
  { title: "Prévia de reembolso", icon: Receipt },
  { title: "Inclusão e exclusão de beneficiários", icon: UserPlus },
  { title: "Autorizações", icon: ShieldCheck },
  { title: "Marcação de consultas e exames", icon: CalendarCheck },
  { title: "Análise de reajuste", icon: LineChart },
  { title: "Treinamentos e apoio ao RH", icon: GraduationCap },
] as const;

type PublicMeetingLpSectionsProps = {
  data: PublicScheduleShareData;
  countdown: string;
  onJoinAction: () => void;
  onInteraction?: (eventType: "open" | "click") => Promise<void>;
};

export function PublicMeetingLpSections({
  data,
  countdown,
  onJoinAction,
  onInteraction,
}: PublicMeetingLpSectionsProps) {
  const canJoin = data.joinAllowed && !!data.meetingLink;

  const renderSectionCta = (className: string) => {
    if (canJoin) {
      return (
        <a
          href={data.meetingLink!}
          target="_blank"
          rel="noreferrer"
          onClick={() => void onInteraction?.("click")}
          className={className}
        >
          Participar da reunião
        </a>
      );
    }

    return (
      <button type="button" onClick={onJoinAction} className={className}>
        Participar da reunião
      </button>
    );
  };

  return (
    <>
      <section aria-label="Operadoras parceiras" className="overflow-hidden border-y border-border bg-card/60 py-6">
        <style>{`
          @keyframes cs-marquee {
            0% { transform: translateX(0); }
            100% { transform: translateX(-50%); }
          }
          .cs-marquee-track {
            animation: cs-marquee 28s linear infinite;
          }
          @media (prefers-reduced-motion: reduce) {
            .cs-marquee-track {
              animation: none;
            }
          }
        `}</style>
        <div className="cs-marquee-track flex w-max items-center gap-12 px-6">
          {[...HEALTH_OPERATORS, ...HEALTH_OPERATORS].map((op, index) => (
            <div
              key={`${op.name}-${index}`}
              className="flex h-10 shrink-0 items-center justify-center opacity-80 grayscale transition hover:opacity-100 hover:grayscale-0"
            >
              <img
                src={op.logo}
                alt={op.name}
                className="h-7 w-auto max-w-[132px] object-contain"
                loading="lazy"
              />
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="two-paths-title" className="mx-auto w-full max-w-5xl px-4 py-16 sm:px-6 sm:py-20">
        <h2
          id="two-paths-title"
          className="font-display text-3xl font-light tracking-tight text-foreground sm:text-4xl"
        >
          Dois caminhos. <strong className="font-bold">Qual é o seu?</strong>
        </h2>

        <div className="mt-8 grid gap-6 md:grid-cols-2">
          <article className="flex flex-col justify-between gap-8 rounded-2xl border border-border bg-card p-8 shadow-sm">
            <div className="flex flex-col gap-3">
              <SlidersHorizontal className="size-5 text-primary" aria-hidden />
              <h3 className="font-display text-xl font-semibold text-foreground">
                Reestruturação inteligente
              </h3>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Você já tem plano. Entendemos o contrato atual e buscamos soluções melhores de acordo com o seu momento.
              </p>
            </div>
            <div>
              {renderSectionCta(
                "inline-flex min-h-11 items-center text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              )}
            </div>
          </article>

          <article className="flex flex-col justify-between gap-8 rounded-2xl border border-foreground/15 bg-foreground p-8 text-background shadow-sm">
            <div className="flex flex-col gap-3">
              <Shield className="size-5 text-primary" aria-hidden />
              <h3 className="font-display text-xl font-semibold text-background">
                Proteger o empresário
              </h3>
              <p className="text-sm leading-relaxed text-background/75">
                Ficar sem plano de saúde é estar vulnerável. Estruturamos a proteção certa para você, sua família e sua empresa.
              </p>
            </div>
            <div>
              {renderSectionCta(
                "inline-flex min-h-11 items-center text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              )}
            </div>
          </article>
        </div>
      </section>

      <section aria-labelledby="how-we-work-title" className="mx-auto w-full max-w-5xl px-4 pb-16 sm:px-6 sm:pb-20">
        <h2
          id="how-we-work-title"
          className="font-display text-3xl font-light tracking-tight text-foreground sm:text-4xl"
        >
          Como <strong className="font-bold">trabalhamos</strong>
        </h2>

        <div className="mt-8 grid gap-0 border-t border-border md:grid-cols-3">
          {WORKFLOW_STEPS.map((step, index) => {
            const Icon = step.icon;
            return (
              <div
                key={step.number}
                className={`flex flex-col gap-3 py-8 md:px-6 ${
                  index === 0 ? "md:pl-0" : "border-t border-border md:border-l md:border-t-0"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-display text-4xl font-light tracking-tight text-primary">
                    {step.number}
                  </span>
                  <Icon className="size-5 text-primary" aria-hidden />
                </div>
                <h3 className="font-display text-base font-semibold text-foreground">
                  {step.title}
                </h3>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {step.description}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="what-we-do-title" className="bg-foreground py-16 text-background sm:py-20">
        <div className="mx-auto w-full max-w-5xl px-4 sm:px-6">
          <h2
            id="what-we-do-title"
            className="font-display text-3xl font-light tracking-tight text-background sm:text-4xl"
          >
            O que fazemos <strong className="font-bold">por você</strong>
          </h2>

          <div className="mt-8 grid grid-cols-1 border-l border-t border-background/15 sm:grid-cols-2 lg:grid-cols-3">
            {SERVICES_FOR_YOU.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="flex flex-col justify-between gap-8 border-b border-r border-background/15 p-6"
                >
                  <Icon className="size-5 text-primary" aria-hidden />
                  <h3 className="font-display text-sm font-medium leading-snug text-background">
                    {item.title}
                  </h3>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section aria-labelledby="closing-diagnostic-title" className="mx-auto flex w-full max-w-xl flex-col items-center gap-8 px-4 py-16 text-center sm:px-6 sm:py-20">
        <h2
          id="closing-diagnostic-title"
          className="font-display text-3xl font-light tracking-tight text-foreground sm:text-4xl"
        >
          O primeiro passo é <strong className="font-bold">o diagnóstico.</strong>
        </h2>

        <PublicMeetingCalendarCard
          data={data}
          countdown={countdown}
          showCalendarLink={false}
          onInteraction={onInteraction}
        />
      </section>
    </>
  );
}
