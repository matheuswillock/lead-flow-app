"use client"

import { useState } from "react"
import { ExternalLink, FileText, Code2 } from "lucide-react"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/reui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/reui/dialog"
import { Skeleton } from "@/components/reui/skeleton"
import { useTimezone } from "@/app/context/TimezoneContext"
import { formatIntimezone } from "@/lib/dates/formatters"
import {
  getBackofficeEmailCategoryLabel,
  getBackofficeEmailDispatchStatusBadgeClass,
  getBackofficeEmailDispatchStatusLabel,
  getBackofficeEmailEventTypeLabel,
  getBackofficeEmailProviderLabel,
  getBackofficeEmailRecipientKindLabel,
} from "@/lib/backoffice-email-dispatch"
import type { BackofficeEmailDispatchEventItem, BackofficeEmailDispatchPreview } from "../types"

interface BackofficeEmailDispatchPreviewDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  isLoading: boolean
  error: string | null
  preview: BackofficeEmailDispatchPreview | null
}

function formatDateTimeOrDash(value: string | null, tz: string): string {
  if (!value) return "—"
  return formatIntimezone(new Date(value), "dd/MM/yyyy HH:mm:ss", tz)
}

function renderEventMetadata(event: BackofficeEmailDispatchEventItem) {
  const metadata = event.metadata
  if (!metadata) return null

  const link = typeof metadata.link === "string" ? metadata.link : null
  const bounceMessage = typeof metadata.bounceMessage === "string" ? metadata.bounceMessage : null
  const origin = typeof metadata.origin === "string" ? metadata.origin : null

  return (
    <div className="flex flex-wrap items-center justify-center gap-1.5 text-xs text-muted-foreground">
      {origin ? <Badge variant="outline">Origem: {origin}</Badge> : null}
      {link ? (
        <a
          href={link}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex max-w-md items-center gap-1 truncate text-primary underline-offset-2 hover:underline"
        >
          <ExternalLink className="size-3 shrink-0" />
          <span className="truncate">{link}</span>
        </a>
      ) : null}
      {bounceMessage ? <span className="text-destructive">{bounceMessage}</span> : null}
    </div>
  )
}

export function BackofficeEmailDispatchPreviewDialog({
  open,
  onOpenChange,
  isLoading,
  error,
  preview,
}: BackofficeEmailDispatchPreviewDialogProps) {
  const { tz } = useTimezone()
  const [viewMode, setViewMode] = useState<"html" | "text">("html")

  const hasHtml = Boolean(preview?.htmlContent)
  const hasText = Boolean(preview?.textContent)
  const activeMode = viewMode === "text" && hasText ? "text" : hasHtml ? "html" : "text"

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] flex-col sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle className="pr-6">
            {preview?.subject ?? "Pré-visualização do e-mail"}
          </DialogTitle>
          <DialogDescription>
            {preview
              ? `Enviado para ${preview.recipientEmail} (${getBackofficeEmailRecipientKindLabel(preview.recipientKind)})`
              : "Detalhes e conteúdo do e-mail enviado."}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-1 flex-col gap-4 overflow-y-auto py-2">
          {isLoading ? (
            <div className="flex flex-col gap-3">
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-64 w-full" />
            </div>
          ) : error ? (
            <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </div>
          ) : preview ? (
            <>
              <div className="grid grid-cols-1 gap-3 rounded-lg border bg-muted/20 p-3 text-xs sm:grid-cols-2 lg:grid-cols-3">
                <div className="flex flex-col gap-0.5">
                  <span className="text-muted-foreground">Status</span>
                  <Badge
                    variant="outline"
                    className={`w-fit ${getBackofficeEmailDispatchStatusBadgeClass(preview.status)}`}
                  >
                    {getBackofficeEmailDispatchStatusLabel(preview.status)}
                  </Badge>
                </div>

                <div className="flex flex-col gap-0.5">
                  <span className="text-muted-foreground">Categoria</span>
                  <span className="font-medium">
                    {getBackofficeEmailCategoryLabel(preview.category)}
                    {preview.campaignName ? ` · ${preview.campaignName}` : ""}
                  </span>
                </div>

                <div className="flex flex-col gap-0.5">
                  <span className="text-muted-foreground">Provedor</span>
                  <span className="font-medium">{getBackofficeEmailProviderLabel(preview.provider)}</span>
                </div>

                <div className="flex flex-col gap-0.5">
                  <span className="text-muted-foreground">Enviado em</span>
                  <span className="font-medium">{formatDateTimeOrDash(preview.sentAt, tz)}</span>
                </div>

                <div className="flex flex-col gap-0.5">
                  <span className="text-muted-foreground">Entregue em</span>
                  <span className="font-medium">{formatDateTimeOrDash(preview.deliveredAt, tz)}</span>
                </div>

                <div className="flex flex-col gap-0.5">
                  <span className="text-muted-foreground">Aberto / Clicado</span>
                  <span className="font-medium">
                    {preview.openedAt ? formatDateTimeOrDash(preview.openedAt, tz) : "—"}
                    {preview.clickedAt ? ` / ${formatDateTimeOrDash(preview.clickedAt, tz)}` : ""}
                  </span>
                </div>
              </div>

              {preview.errorMessage ? (
                <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                  Erro registrado: {preview.errorMessage}
                </div>
              ) : null}

              {preview.events.length > 0 ? (
                <div className="flex flex-col gap-3 rounded-lg border p-3">
                  <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Linha do tempo de eventos
                  </span>
                  <div className="overflow-x-auto pb-1">
                    <ol className="mx-auto flex min-w-max items-start justify-center">
                      {[...preview.events]
                        .sort(
                          (a, b) =>
                            new Date(a.occurredAt).getTime() - new Date(b.occurredAt).getTime()
                        )
                        .map((event, index, arr) => {
                          const isNegative =
                            event.type === "bounced" ||
                            event.type === "complained" ||
                            event.type === "failed" ||
                            event.type === "suppressed"
                          const isFirst = index === 0
                          const isLast = index === arr.length - 1
                          return (
                            <li
                              key={event.id}
                              className="relative flex min-w-[10rem] max-w-[13rem] flex-col items-center gap-1.5 px-3 text-center"
                            >
                              {!isFirst ? (
                                <span
                                  aria-hidden="true"
                                  className="absolute left-0 top-[5px] h-px w-1/2 bg-border"
                                />
                              ) : null}
                              {!isLast ? (
                                <span
                                  aria-hidden="true"
                                  className="absolute right-0 top-[5px] h-px w-1/2 bg-border"
                                />
                              ) : null}
                              <span
                                className={`relative z-10 size-2.5 shrink-0 rounded-full ${
                                  isNegative ? "bg-destructive" : "bg-primary"
                                }`}
                              />
                              <div className="flex flex-col items-center gap-1">
                                <Badge variant="outline" className="w-fit text-xs">
                                  {getBackofficeEmailEventTypeLabel(event.type)}
                                </Badge>
                                <span className="text-[11px] text-muted-foreground">
                                  {formatIntimezone(
                                    new Date(event.occurredAt),
                                    "dd/MM/yyyy HH:mm:ss",
                                    tz
                                  )}
                                </span>
                                <div className="flex flex-col items-center">
                                  {renderEventMetadata(event)}
                                </div>
                              </div>
                            </li>
                          )
                        })}
                    </ol>
                  </div>
                </div>
              ) : null}

              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Conteúdo do e-mail enviado
                    {preview.fallbackFromResend ? " (recuperado via Resend)" : ""}
                  </span>

                  {hasHtml && hasText ? (
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant={activeMode === "html" ? "secondary" : "ghost"}
                        size="sm"
                        className="h-7 px-2 text-xs"
                        onClick={() => setViewMode("html")}
                      >
                        <Code2 className="size-3.5" />
                        HTML
                      </Button>
                      <Button
                        type="button"
                        variant={activeMode === "text" ? "secondary" : "ghost"}
                        size="sm"
                        className="h-7 px-2 text-xs"
                        onClick={() => setViewMode("text")}
                      >
                        <FileText className="size-3.5" />
                        Texto
                      </Button>
                    </div>
                  ) : null}
                </div>

                {activeMode === "html" && preview.htmlContent ? (
                  <iframe
                    srcDoc={preview.htmlContent}
                    sandbox=""
                    title={`Pré-visualização: ${preview.subject}`}
                    className="h-[26rem] w-full rounded-md border bg-background"
                  />
                ) : preview.textContent ? (
                  <pre className="max-h-[26rem] overflow-auto whitespace-pre-wrap rounded-md border bg-muted/20 p-4 font-mono text-xs">
                    {preview.textContent}
                  </pre>
                ) : (
                  <div className="rounded-md border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
                    Conteúdo HTML/texto indisponível para este disparo histórico.
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  )
}
