"use client"

import { AlertTriangle, Bell, CreditCard, FileCheck2, History, Mail, RotateCw, type LucideIcon } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/reui/alert"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/reui/button"
import { Skeleton } from "@/components/reui/skeleton"
import { InvoiceStatusBadge } from "../../../../features/components/InvoiceStatusBadge"
import {
  BILLING_TYPE_LABELS,
  formatChannelName,
  formatInvoiceCurrency,
  formatInvoiceDateTime,
  formatNotificationStatus,
  formatProviderName,
} from "../../../../features/utils/invoicePresentation"
import type {
  InvoiceAttemptEvent,
  InvoiceExternalPaymentEvent,
  InvoiceHistory,
  InvoiceHistoryEvent,
  InvoiceNotificationEvent,
} from "../context/BackofficeClientInvoiceDetailsTypes"

const CHANNEL_ICONS: Record<string, LucideIcon> = { email: Mail }

function eventIcon(event: InvoiceHistoryEvent): LucideIcon {
  if (event.kind === "attempt") return CreditCard
  if (event.kind === "external_payment") return FileCheck2
  return CHANNEL_ICONS[event.channel] ?? Bell
}

function EventTime({ occurredAt, tz }: { occurredAt: string; tz: string }) {
  return (
    <time dateTime={occurredAt} className="text-xs text-muted-foreground">
      {formatInvoiceDateTime(occurredAt, tz)}
    </time>
  )
}

function AttemptDetails({ event, tz }: { event: InvoiceAttemptEvent; tz: string }) {
  const facts = [
    event.provider ? formatProviderName(event.provider) : null,
    event.method === "UNDEFINED" ? null : BILLING_TYPE_LABELS[event.method],
    formatInvoiceCurrency(event.amount),
  ].filter(Boolean)
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-medium">Tentativa de pagamento</p>
        <InvoiceStatusBadge status={event.status} />
      </div>
      <p className="text-muted-foreground">{facts.join(" · ")}</p>
      {event.failureReason ? <p className="break-words">Motivo: {event.failureReason}</p> : null}
      {event.externalId ? (
        <p className="font-mono text-xs break-all text-muted-foreground">{event.externalId}</p>
      ) : null}
      <EventTime occurredAt={event.occurredAt} tz={tz} />
    </>
  )
}

function NotificationDetails({ event, tz }: { event: InvoiceNotificationEvent; tz: string }) {
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-medium">{formatChannelName(event.channel)}</p>
        <Badge variant="outline">{formatNotificationStatus(event.status)}</Badge>
      </div>
      <p className="break-words">{event.title}</p>
      <p className="break-all text-muted-foreground">Para {event.recipient}</p>
      {event.failureReason ? <p className="break-words">Motivo: {event.failureReason}</p> : null}
      <EventTime occurredAt={event.occurredAt} tz={tz} />
      {event.updates.length > 0 ? (
        <ul className="flex flex-col gap-1 text-xs text-muted-foreground">
          {event.updates.map((update) => (
            <li key={update.id}>
              {formatNotificationStatus(update.type)} em {formatInvoiceDateTime(update.occurredAt, tz)}
            </li>
          ))}
        </ul>
      ) : null}
    </>
  )
}

function ExternalPaymentDetails({ event, tz }: { event: InvoiceExternalPaymentEvent; tz: string }) {
  return (
    <>
      <p className="font-medium">Baixa externa registrada</p>
      <p className="break-words text-muted-foreground">Referência: {event.reference}</p>
      {event.proofUrl ? (
        <a
          href={event.proofUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex w-fit items-center text-primary underline-offset-4 hover:underline max-lg:min-h-11"
        >
          Abrir comprovante
        </a>
      ) : null}
      <EventTime occurredAt={event.occurredAt} tz={tz} />
    </>
  )
}

function EventDetails({ event, tz }: { event: InvoiceHistoryEvent; tz: string }) {
  if (event.kind === "attempt") return <AttemptDetails event={event} tz={tz} />
  if (event.kind === "external_payment") return <ExternalPaymentDetails event={event} tz={tz} />
  return <NotificationDetails event={event} tz={tz} />
}

type InvoiceHistorySectionProps = {
  history: InvoiceHistory | null
  isLoading: boolean
  error: string | null
  tz: string
  onRetry: () => void
}

export function InvoiceHistorySection({ history, isLoading, error, tz, onRetry }: InvoiceHistorySectionProps) {
  function renderEvents() {
    if (error) {
      return (
        <Alert variant="destructive">
          <AlertTriangle className="size-4" aria-hidden />
          <AlertTitle>{error}</AlertTitle>
          <AlertDescription>
            <Button type="button" variant="outline" size="sm" className="mt-2 max-lg:h-11" onClick={onRetry}>
              <RotateCw data-icon="inline-start" />
              Tentar novamente
            </Button>
          </AlertDescription>
        </Alert>
      )
    }
    if (isLoading || !history) {
      return (
        <div className="flex flex-col gap-3" role="status" aria-label="Carregando histórico">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      )
    }
    if (history.events.length === 0) {
      return (
        <p className="text-sm text-muted-foreground">
          Nenhuma tentativa de pagamento nem aviso registrado para esta fatura.
        </p>
      )
    }
    return (
      <ol className="flex flex-col gap-5" data-testid="invoice-history">
        {history.events.map((event) => {
          const Icon = eventIcon(event)
          return (
            <li key={`${event.kind}:${event.id}`} className="grid grid-cols-[2rem_minmax(0,1fr)] gap-3 text-sm">
              <span className="flex size-8 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <Icon className="size-4" aria-hidden />
              </span>
              <div className="flex min-w-0 flex-col gap-1">
                <EventDetails event={event} tz={tz} />
              </div>
            </li>
          )
        })}
      </ol>
    )
  }

  return (
    <section className="flex flex-col gap-4" aria-labelledby="invoice-history-title">
      <h2 id="invoice-history-title" className="flex items-center gap-2 text-base font-semibold">
        <History className="size-4 text-primary" aria-hidden />
        Histórico
      </h2>
      {!error && !isLoading && history && history.incompleteChannels.length > 0 ? (
        <p role="status" className="text-sm text-muted-foreground">
          Não foi possível consultar: {history.incompleteChannels.map(formatChannelName).join(", ")}. Pode haver avisos
          que não aparecem aqui.
        </p>
      ) : null}
      {renderEvents()}
    </section>
  )
}
