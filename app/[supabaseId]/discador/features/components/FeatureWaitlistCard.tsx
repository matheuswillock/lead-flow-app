"use client"

import {
  CheckCircle2,
  Clock,
  Loader2,
  PhoneCall,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react"
import type { CountryCode } from "libphonenumber-js/min"
import { BrazilianPhoneInput } from "@/components/forms/fields/BrazilianPhoneInput"
import { Alert, AlertDescription, AlertTitle } from "@/components/reui/alert"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/reui/button"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/reui/field"
import { Separator } from "@/components/reui/separator"
import { Skeleton } from "@/components/reui/skeleton"
import { Textarea } from "@/components/reui/textarea"
import type { FeatureWaitlistStatusData } from "../context/FeatureWaitlistTypes"

interface FeatureWaitlistCardProps {
  status: FeatureWaitlistStatusData | null
  isLoading: boolean
  isSubmitting: boolean
  errorMessage: string | null
  contactPhone: string
  contactPhoneCountry?: CountryCode
  notes: string
  onChangeContactPhone: (value: string) => void
  onChangeContactPhoneCountry?: (country: CountryCode) => void
  onChangeNotes: (value: string) => void
  onSubmit: () => void
  onRetry: () => void
}

function formatDateTimePtBr(value: string): string {
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) {
    return "Agora"
  }
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(parsed)
}

export function FeatureWaitlistCard({
  status,
  isLoading,
  isSubmitting,
  errorMessage,
  contactPhone,
  contactPhoneCountry = "BR",
  notes,
  onChangeContactPhone,
  onChangeContactPhoneCountry,
  onChangeNotes,
  onSubmit,
  onRetry,
}: FeatureWaitlistCardProps) {
  if (isLoading) {
    return (
      <div className="flex w-full flex-col gap-6 px-4 py-6 md:px-8">
        <div className="space-y-2">
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-4 w-full max-w-xl" />
        </div>
        <Separator />
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-7">
            <Skeleton className="h-5 w-44" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-10 w-52" />
          </div>
          <div className="space-y-4 lg:col-span-5 lg:border-l lg:border-border lg:pl-8">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        </div>
      </div>
    )
  }

  if (errorMessage || !status) {
    return (
      <div className="flex w-full flex-1 flex-col items-start justify-center gap-4 px-4 py-12 md:px-8">
        <div className="max-w-lg space-y-2">
          <h1 className="text-lg font-semibold text-foreground">
            Não foi possível abrir a lista de espera
          </h1>
          <p className="text-sm text-muted-foreground">
            {errorMessage ?? "A funcionalidade solicitada não está disponível no momento."}
          </p>
        </div>
        <Button type="button" variant="outline" onClick={onRetry} className="max-lg:h-11">
          <RefreshCw className="size-4" aria-hidden />
          Tentar novamente
        </Button>
      </div>
    )
  }

  const isJoined = status.isJoined && Boolean(status.entry)
  const roleLabel = status.requester.role === "master" ? "Master" : "Manager"

  return (
    <div className="flex w-full flex-col gap-6 px-4 py-6 md:px-8">
      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <PhoneCall className="size-5 text-primary" aria-hidden />
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {status.feature.name}
          </h1>
          <Badge variant="secondary" className="gap-1.5 bg-primary/15 text-primary hover:bg-primary/15">
            <Clock className="size-3.5" aria-hidden />
            Em breve
          </Badge>
          {isJoined ? (
            <Badge className="gap-1.5 bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/15">
              <CheckCircle2 className="size-3.5" aria-hidden />
              Na lista de espera
            </Badge>
          ) : null}
        </div>

        <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
          {status.feature.description?.trim() ||
            "Ligue para seus leads direto do Corretor Studio com registro automático no histórico comercial e acompanhamento da equipe."}
        </p>
      </header>

      <Separator />

      {isJoined && status.entry ? (
        <Alert className="border-emerald-500/30 bg-emerald-500/10 text-foreground">
          <CheckCircle2 className="size-4 text-emerald-600" aria-hidden />
          <AlertTitle className="font-semibold text-foreground">
            Você já está na lista de espera
          </AlertTitle>
          <AlertDescription className="text-sm text-muted-foreground">
            Sua solicitação foi registrada em{" "}
            <span className="font-medium text-foreground">
              {formatDateTimePtBr(status.entry.createdAt)}
            </span>
            . Nossa equipe vai priorizar a liberação do módulo{" "}
            <span className="font-medium text-foreground">{status.feature.name}</span> para o time{" "}
            <span className="font-medium text-foreground">
              {status.requester.teamName || status.requester.accountName || "ativo"}
            </span>
            . Se quiser, atualize seu telefone ou observações abaixo.
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-10 lg:grid-cols-12">
        <section className="flex flex-col gap-5 lg:col-span-7">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-foreground">
              {isJoined ? "Dados da sua inscrição" : "Entrar na lista de espera"}
            </h2>
            <p className="text-sm text-muted-foreground">
              {isJoined
                ? "Confira ou atualize seu WhatsApp de contato e o contexto de uso da equipe."
                : "Garanta acesso antecipado para testar e ativar o discador integrado assim que liberarmos a primeira turma."}
            </p>
          </div>

          <form
            onSubmit={(event) => {
              event.preventDefault()
              onSubmit()
            }}
            className="flex flex-col gap-5"
          >
            <FieldGroup className="gap-4">
              <Field>
                <FieldLabel htmlFor="waitlist-contact-phone">
                  WhatsApp / Telefone de contato (opcional)
                </FieldLabel>
                <BrazilianPhoneInput
                  id="waitlist-contact-phone"
                  name="contactPhone"
                  value={contactPhone}
                  country={contactPhoneCountry}
                  onCountryChange={onChangeContactPhoneCountry}
                  onChange={onChangeContactPhone}
                  onPhoneContactChange={(contact) => {
                    if (contact) onChangeContactPhoneCountry?.(contact.phoneCountry)
                  }}
                  placeholder="(11) 90000-0000"
                  autoComplete="tel"
                  disabled={isSubmitting}
                  maxLength={20}
                />
                <FieldDescription className="text-xs">
                  Usaremos este número para avisar sobre o acesso antecipado quando a funcionalidade for ativada.
                </FieldDescription>
              </Field>

              <Field>
                <FieldLabel htmlFor="waitlist-notes">
                  Como sua operação pretende usar o {status.feature.name.toLowerCase()}? (opcional)
                </FieldLabel>
                <Textarea
                  id="waitlist-notes"
                  name="notes"
                  value={notes}
                  onChange={(event) => onChangeNotes(event.target.value)}
                  placeholder="Ex.: Temos 8 corretores ligando diariamente e queremos registrar todas as tentativas no funil."
                  rows={4}
                  maxLength={500}
                  disabled={isSubmitting}
                />
                <FieldDescription className="text-xs">
                  Opcional — ajuda nossa equipe a calibrar os recursos do lançamento ({notes.length}/500 caracteres).
                </FieldDescription>
              </Field>
            </FieldGroup>

            <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
              <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <ShieldCheck className="size-4 shrink-0 text-primary" aria-hidden />
                Disponível apenas para Master e Manager
              </span>

              <Button
                type="submit"
                disabled={isSubmitting}
                className="max-lg:h-11 sm:min-w-52"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="size-4 animate-spin" aria-hidden />
                    Salvando...
                  </>
                ) : isJoined ? (
                  <>
                    <CheckCircle2 className="size-4" aria-hidden />
                    Atualizar inscrição
                  </>
                ) : (
                  <>
                    <Sparkles className="size-4" aria-hidden />
                    Entrar na lista de espera
                  </>
                )}
              </Button>
            </div>
          </form>
        </section>

        <aside className="flex flex-col gap-4 lg:col-span-5 lg:border-l lg:border-border lg:pl-8">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-foreground">Solicitante identificado</h2>
            <p className="text-sm text-muted-foreground">
              Sua inscrição fica vinculada ao seu perfil e ao time ativo.
            </p>
          </div>

          <dl className="divide-y divide-border text-sm">
            <div className="flex flex-col gap-0.5 py-3">
              <dt className="text-xs font-medium text-muted-foreground">Responsável</dt>
              <dd className="truncate font-medium text-foreground">{status.requester.name}</dd>
              {status.requester.email ? (
                <dd className="truncate text-xs text-muted-foreground">{status.requester.email}</dd>
              ) : null}
            </div>

            <div className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <dt className="text-xs font-medium text-muted-foreground">Papel</dt>
                <dd className="truncate font-medium text-foreground">{roleLabel}</dd>
              </div>
              <Badge variant="outline" className="shrink-0">
                {roleLabel}
              </Badge>
            </div>

            <div className="flex flex-col gap-0.5 py-3">
              <dt className="text-xs font-medium text-muted-foreground">Time ativo</dt>
              <dd className="truncate font-medium text-foreground">
                {status.requester.teamName || "Time padrão"}
              </dd>
              {status.requester.accountName ? (
                <dd className="truncate text-xs text-muted-foreground">
                  Conta: {status.requester.accountName}
                </dd>
              ) : null}
            </div>
          </dl>
        </aside>
      </div>
    </div>
  )
}
