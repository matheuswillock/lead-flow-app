"use client"

import { useEffect, useMemo, useState, type KeyboardEvent } from "react"
import { CircleAlert, MoreHorizontal, RefreshCw, RotateCcw } from "lucide-react"
import { Alert, AlertDescription } from "@/components/reui/alert"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/reui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/reui/dropdown-menu"
import { ScrollArea } from "@/components/reui/scroll-area"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/reui/table"
import { cn } from "@/lib/utils"
import type {
  BackofficeEventCatalogItemDto,
  BackofficeEventNotifierDeliveryDto,
} from "../context/BackofficeEventNotifierTypes"

const ORIGIN_LABELS: Record<string, string> = {
  test: "Teste manual",
  adhesion: "Adesão",
  self_checkout: "Self-checkout",
  platform_purchase: "Add-on / Plataforma",
  subscription_renewal: "Renovação",
  operator_checkout: "Operador",
  pending_action: "Ação pendente",
  subscription_change_order: "Alteração de plano",
  standalone_charge: "Cobrança avulsa",
  manual: "Manual",
  webhook_meta: "Webhook Meta",
  landing_page: "Landing page",
  public_form: "Formulário público",
  demo: "Demonstração",
  manager: "Manager",
  payment_failed: "Falha de pagamento",
  delinquency: "Inadimplência",
  cron_failure: "Falha de rotina",
  system_error: "Erro do sistema",
  discador: "Discador",
}

function StatusBadge({ status }: { status: BackofficeEventNotifierDeliveryDto["status"] }) {
  if (status === "sent") {
    return <Badge variant="default">Enviado</Badge>
  }
  if (status === "failed") {
    return <Badge variant="destructive">Falhou</Badge>
  }
  if (status === "processing") {
    return <Badge variant="secondary">Processando</Badge>
  }
  return <Badge variant="outline">Pendente</Badge>
}

function HttpStatusBadge({
  statusCode,
  status,
}: {
  statusCode: number | null
  status: BackofficeEventNotifierDeliveryDto["status"]
}) {
  if (statusCode === null) {
    return <StatusBadge status={status} />
  }
  const isOk = statusCode >= 200 && statusCode < 300
  return (
    <Badge variant={isOk ? "default" : "destructive"} className="font-mono">
      {statusCode}
    </Badge>
  )
}

function formatDateTime(iso: string | null): string {
  if (!iso) return "—"
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return "—"
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "medium",
  }).format(date)
}

function formatPayload(payload: unknown): string {
  if (payload === null || payload === undefined) return "—"
  if (typeof payload === "string") {
    const trimmed = payload.trim()
    if (!trimmed) return "—"
    try {
      return JSON.stringify(JSON.parse(trimmed), null, 2)
    } catch {
      return payload
    }
  }
  try {
    return JSON.stringify(payload, null, 2)
  } catch {
    return String(payload)
  }
}

export function EventNotifierDeliveriesCard({
  deliveries,
  events,
  canEdit,
  retryingId,
  isRefreshing,
  onRetry,
  onRefresh,
}: {
  deliveries: BackofficeEventNotifierDeliveryDto[]
  events: BackofficeEventCatalogItemDto[]
  canEdit: boolean
  retryingId: string | null
  isRefreshing: boolean
  onRetry: (deliveryId: string) => void
  onRefresh: () => void
}) {
  const [eventFilter, setEventFilter] = useState<string>("all")
  const [selectedDeliveryId, setSelectedDeliveryId] = useState<string | null>(null)

  const eventLabelMap = useMemo(
    () => new Map<string, string>(events.map((item) => [item.eventKey, item.label])),
    [events]
  )

  const filteredDeliveries = useMemo(() => {
    if (eventFilter === "all") return deliveries
    return deliveries.filter((item) => item.eventKey === eventFilter)
  }, [deliveries, eventFilter])

  useEffect(() => {
    if (filteredDeliveries.length === 0) {
      setSelectedDeliveryId(null)
      return
    }
    const stillExists = filteredDeliveries.some((item) => item.id === selectedDeliveryId)
    if (!stillExists) {
      setSelectedDeliveryId(filteredDeliveries[0]?.id ?? null)
    }
  }, [filteredDeliveries, selectedDeliveryId])

  const selectedDelivery =
    filteredDeliveries.find((item) => item.id === selectedDeliveryId) ??
    filteredDeliveries[0] ??
    null

  function buildRowTitle(delivery: BackofficeEventNotifierDeliveryDto): string {
    const eventLabel = eventLabelMap.get(delivery.eventKey) ?? delivery.eventKey
    const originLabel = ORIGIN_LABELS[delivery.saleOrigin] ?? delivery.saleOrigin
    const targetName = delivery.configName?.trim()
    return targetName ? `${eventLabel} · ${targetName} (${originLabel})` : `${eventLabel} (${originLabel})`
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold tracking-tight">Logs de Webhook</h2>
            <Badge variant="outline" className="text-xs font-normal">
              Tempo real · {filteredDeliveries.length} registro{filteredDeliveries.length === 1 ? "" : "s"}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Visualize os últimos disparos com status HTTP, tentativas e payload completo (atualização automática a cada 5s).
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-11 sm:min-h-8"
          disabled={isRefreshing}
          onClick={onRefresh}
        >
          <RefreshCw data-icon="inline-start" className={cn(isRefreshing && "animate-spin motion-reduce:animate-none")} />
          Atualizar logs
        </Button>
      </div>
      <div className="space-y-4">
        {events.length > 1 ? (
          <div className="flex flex-wrap gap-1.5">
            <Button
              type="button"
              size="sm"
              variant={eventFilter === "all" ? "default" : "outline"}
              className="min-h-11 sm:min-h-7"
              onClick={() => setEventFilter("all")}
            >
              Todos ({deliveries.length})
            </Button>
            {events.map((ev) => {
              const count = deliveries.filter((d) => d.eventKey === ev.eventKey).length
              return (
                <Button
                  key={ev.eventKey}
                  type="button"
                  size="sm"
                  variant={eventFilter === ev.eventKey ? "default" : "outline"}
                  className="min-h-11 sm:min-h-7"
                  onClick={() => setEventFilter(ev.eventKey)}
                >
                  {ev.label} ({count})
                </Button>
              )
            })}
          </div>
        ) : null}

        <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
            <div className="min-w-0 rounded-md border">
              <div className="border-b px-3 py-2">
                <p className="text-sm font-semibold">Envios</p>
              </div>
              <ScrollArea className="h-[400px]">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Descrição</TableHead>
                      <TableHead className="w-[88px] text-right">Status</TableHead>
                      <TableHead className="w-[48px] text-right">
                        <span className="sr-only">Ações</span>
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredDeliveries.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={3} className="py-10 text-center text-sm text-muted-foreground">
                          Nenhum envio registrado ainda.
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredDeliveries.map((delivery) => {
                        const isSelected = selectedDelivery?.id === delivery.id
                        const isRetrying = retryingId === delivery.id
                        const isActionDisabled = isRetrying || delivery.status === "processing"
                        return (
                          <TableRow
                            key={delivery.id}
                            role="button"
                            tabIndex={0}
                            className={cn("cursor-pointer", isSelected && "bg-muted/60")}
                            onClick={() => setSelectedDeliveryId(delivery.id)}
                            onKeyDown={(event: KeyboardEvent<HTMLTableRowElement>) => {
                              if (event.target !== event.currentTarget) return
                              if (event.key === "Enter" || event.key === " ") {
                                event.preventDefault()
                                setSelectedDeliveryId(delivery.id)
                              }
                            }}
                          >
                            <TableCell className="min-w-0">
                              <div className="flex min-w-0 flex-col gap-1">
                                <p className="truncate font-medium" title={buildRowTitle(delivery)}>
                                  {buildRowTitle(delivery)}
                                </p>
                                <p className="truncate text-xs text-muted-foreground">
                                  {formatDateTime(delivery.createdAt)} · {delivery.attemptCount} tentativa
                                  {delivery.attemptCount === 1 ? "" : "s"}
                                </p>
                              </div>
                            </TableCell>
                            <TableCell className="text-right">
                              <HttpStatusBadge
                                statusCode={delivery.lastStatusCode}
                                status={delivery.status}
                              />
                            </TableCell>
                            <TableCell className="text-right">
                              {canEdit ? (
                                <DropdownMenu>
                                  <DropdownMenuTrigger asChild>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon"
                                      className="size-11 sm:size-8"
                                      aria-label="Ações do envio"
                                      disabled={isActionDisabled}
                                      onClick={(event) => event.stopPropagation()}
                                    >
                                      {isRetrying ? (
                                        <RotateCcw className="size-4 animate-spin motion-reduce:animate-none" />
                                      ) : (
                                        <MoreHorizontal className="size-4" />
                                      )}
                                    </Button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent
                                    align="end"
                                    onClick={(event) => event.stopPropagation()}
                                  >
                                    <DropdownMenuItem
                                      disabled={isActionDisabled}
                                      onClick={() => onRetry(delivery.id)}
                                    >
                                      <RotateCcw className="mr-2 size-4" />
                                      Reenviar para o webhook
                                    </DropdownMenuItem>
                                  </DropdownMenuContent>
                                </DropdownMenu>
                              ) : (
                                <span className="text-xs text-muted-foreground">—</span>
                              )}
                            </TableCell>
                          </TableRow>
                        )
                      })
                    )}
                  </TableBody>
                </Table>
              </ScrollArea>
            </div>

            <div className="min-w-0 rounded-md border">
              <div className="border-b px-3 py-2">
                <p className="text-sm font-semibold">Detalhes</p>
              </div>
              {selectedDelivery ? (
                <ScrollArea className="h-[400px] p-4" viewportClassName="[&>div]:!block">
                  <div className="flex min-w-0 flex-col gap-4 pr-2">
                    <div className="flex flex-col gap-1">
                      <p className="text-sm font-semibold">{buildRowTitle(selectedDelivery)}</p>
                      <p className="break-all font-mono text-xs text-muted-foreground">
                        {selectedDelivery.targetUrl}
                      </p>
                    </div>

                    <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                      <div className="flex flex-col gap-1">
                        <dt className="text-xs font-semibold text-muted-foreground">Data da requisição</dt>
                        <dd className="text-xs">{formatDateTime(selectedDelivery.createdAt)}</dd>
                      </div>
                      <div className="flex flex-col gap-1">
                        <dt className="text-xs font-semibold text-muted-foreground">Status HTTP</dt>
                        <dd>
                          <HttpStatusBadge
                            statusCode={selectedDelivery.lastStatusCode}
                            status={selectedDelivery.status}
                          />
                        </dd>
                      </div>
                      <div className="flex flex-col gap-1">
                        <dt className="text-xs font-semibold text-muted-foreground">Resultado</dt>
                        <dd>
                          <StatusBadge status={selectedDelivery.status} />
                        </dd>
                      </div>
                      <div className="flex flex-col gap-1">
                        <dt className="text-xs font-semibold text-muted-foreground">Método / Tentativas</dt>
                        <dd className="font-mono text-xs">
                          POST · {selectedDelivery.attemptCount}x
                        </dd>
                      </div>
                    </dl>

                    {selectedDelivery.lastError ? (
                      <Alert variant="destructive">
                        <CircleAlert className="size-4" />
                        <AlertDescription className="break-words text-xs">
                          {selectedDelivery.lastError}
                        </AlertDescription>
                      </Alert>
                    ) : null}

                    <div className="flex min-w-0 flex-col gap-2">
                      <p className="text-sm font-semibold">Conteúdo da requisição</p>
                      <pre className="max-h-[200px] max-w-full overflow-auto rounded-md border bg-muted/40 p-3 font-mono text-xs leading-relaxed">
                        {formatPayload(selectedDelivery.payload)}
                      </pre>
                    </div>

                    <div className="flex min-w-0 flex-col gap-2">
                      <p className="text-sm font-semibold">Conteúdo da resposta</p>
                      <pre className="max-h-[160px] max-w-full overflow-auto rounded-md border bg-muted/40 p-3 font-mono text-xs leading-relaxed">
                        {formatPayload(selectedDelivery.lastResponseBody)}
                      </pre>
                    </div>
                  </div>
                </ScrollArea>
              ) : (
                <div className="flex h-[400px] items-center justify-center p-6">
                  <p className="text-center text-sm text-muted-foreground">
                    Selecione um envio para visualizar os detalhes completos.
                  </p>
                </div>
              )}
            </div>
          </div>
      </div>
    </section>
  )
}
