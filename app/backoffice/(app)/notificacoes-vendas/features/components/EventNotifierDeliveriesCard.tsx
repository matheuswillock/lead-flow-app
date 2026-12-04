"use client"

import { RefreshCw } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import type { BackofficeEventNotifierDeliveryDto } from "../context/BackofficeEventNotifierTypes"

const SALE_ORIGIN_LABELS: Record<string, string> = {
  test: "Teste manual",
  adhesion: "Adesão",
  self_checkout: "Self-checkout",
  platform_purchase: "Add-on / Plataforma",
  subscription_renewal: "Renovação",
  operator_checkout: "Operador",
  pending_action: "Ação pendente",
  subscription_change_order: "Alteração de plano",
  standalone_charge: "Cobrança avulsa",
}

function formatDeliveryDetail(delivery: BackofficeEventNotifierDeliveryDto): string {
  const errorText = delivery.lastError?.trim() || ""
  const bodyText = delivery.lastResponseBody?.trim() || ""
  if (errorText && bodyText && !errorText.includes(bodyText)) {
    return `${errorText} — ${bodyText}`
  }
  return errorText || bodyText || "—"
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

function formatDateTime(iso: string | null): string {
  if (!iso) return "—"
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return "—"
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(date)
}

export function EventNotifierDeliveriesCard({
  deliveries,
  canEdit,
  retryingId,
  isRefreshing,
  onRetry,
  onRefresh,
}: {
  deliveries: BackofficeEventNotifierDeliveryDto[]
  canEdit: boolean
  retryingId: string | null
  isRefreshing: boolean
  onRetry: (deliveryId: string) => void
  onRefresh: () => void
}) {
  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle>Histórico de envios</CardTitle>
            <Badge variant="outline" className="text-xs font-normal">
              Tempo real
            </Badge>
          </div>
          <CardDescription>
            Últimos disparos registrados para compras confirmadas e testes do Corretor Studio (atualização automática a cada 5s).
          </CardDescription>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-11 sm:min-h-8"
          disabled={isRefreshing}
          onClick={onRefresh}
        >
          <RefreshCw data-icon="inline-start" className={isRefreshing ? "animate-spin" : undefined} />
          Atualizar
        </Button>
      </CardHeader>
      <CardContent>
        {deliveries.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            Nenhum envio registrado ainda.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Data</TableHead>
                  <TableHead>Origem</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>HTTP</TableHead>
                  <TableHead>Tentativas</TableHead>
                  <TableHead>Detalhe</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {deliveries.map((delivery) => {
                  const isRetrying = retryingId === delivery.id
                  const detail = formatDeliveryDetail(delivery)
                  return (
                    <TableRow key={delivery.id}>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        {formatDateTime(delivery.createdAt)}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-sm">
                        {SALE_ORIGIN_LABELS[delivery.saleOrigin] ?? delivery.saleOrigin}
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={delivery.status} />
                      </TableCell>
                      <TableCell className="whitespace-nowrap font-mono text-xs">
                        {delivery.lastStatusCode ?? "—"}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs">
                        {delivery.attemptCount}
                      </TableCell>
                      <TableCell className="max-w-xs truncate text-xs text-muted-foreground" title={detail}>
                        {detail}
                      </TableCell>
                      <TableCell className="text-right">
                        {delivery.status !== "sent" && canEdit ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="min-h-11 sm:min-h-8"
                            disabled={isRetrying}
                            onClick={() => onRetry(delivery.id)}
                          >
                            <RefreshCw
                              data-icon="inline-start"
                              className={isRetrying ? "animate-spin" : undefined}
                            />
                            {isRetrying ? "Reenviando..." : "Reenviar"}
                          </Button>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
