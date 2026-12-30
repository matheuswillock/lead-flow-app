"use client"

import { useState, type ReactNode } from "react"
import { AlertTriangle, ReceiptText, RotateCw } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/reui/alert"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/reui/alert-dialog"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/reui/button"
import { Card, CardContent, CardHeader } from "@/components/reui/card"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/reui/empty"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/reui/select"
import { Skeleton } from "@/components/reui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/reui/table"
import { toast } from "@/components/smoothui/toast"
import { useTimezone } from "@/app/context/TimezoneContext"
import { toUserToastMessage } from "@/lib/ui/to-user-toast-message"
import { useBackofficeClientDetails } from "../context/BackofficeClientDetailsContext"
import type { BackofficeClientInvoice, BackofficeClientInvoiceFilters } from "../context/BackofficeClientDetailsTypes"
import {
  formatInvoiceCurrency,
  formatInvoiceDate,
  formatProviderName,
  INVOICE_SUMMARY_CLASSES,
} from "../utils/invoicePresentation"
import { BackofficeExternalPaymentDialog } from "./BackofficeExternalPaymentDialog"
import { BackofficeInvoiceActionsMenu } from "./BackofficeInvoiceActionsMenu"
import { InvoiceStatusBadge } from "./InvoiceStatusBadge"

const STATUS_OPTIONS: ReadonlyArray<{ value: BackofficeClientInvoiceFilters["status"]; label: string }> = [
  { value: "all", label: "Todos os status" },
  { value: "paid", label: "Pagas" },
  { value: "upcoming", label: "A vencer" },
  { value: "overdue", label: "Vencidas" },
  { value: "closed", label: "Canceladas e não concluídas" },
]

const PERIOD_OPTIONS: ReadonlyArray<{ value: BackofficeClientInvoiceFilters["period"]; label: string }> = [
  { value: "all", label: "Todo período" },
  { value: "7d", label: "Últimos 7 dias" },
  { value: "30d", label: "Últimos 30 dias" },
  { value: "90d", label: "Últimos 90 dias" },
  { value: "this_month", label: "Mês atual" },
]

type InvoiceListProps = {
  invoices: readonly BackofficeClientInvoice[]
  clientId: string
  tz: string
  onCancel: (invoice: BackofficeClientInvoice) => void
  onMarkPaidExternally: (invoice: BackofficeClientInvoice) => void
}

/** Identifica a fatura abaixo do nome; quando o código repete o nome, a descrição informa mais. */
function InvoiceReference({ invoice }: { invoice: BackofficeClientInvoice }) {
  const reference =
    invoice.invoiceIdDisplay === invoice.invoiceName ? invoice.description : invoice.invoiceIdDisplay
  return (
    <p className="truncate text-xs text-muted-foreground" title={reference}>
      {reference}
    </p>
  )
}

function InvoiceCards({ invoices, clientId, tz, onCancel, onMarkPaidExternally }: InvoiceListProps) {
  return (
    <ul className="flex flex-col divide-y lg:hidden" data-testid="invoice-cards">
      {invoices.map((invoice) => (
        <li key={invoice.id} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-medium break-words">{invoice.invoiceName}</p>
              <InvoiceReference invoice={invoice} />
            </div>
            <BackofficeInvoiceActionsMenu
              invoice={invoice}
              clientId={clientId}
              onCancel={onCancel}
              onMarkPaidExternally={onMarkPaidExternally}
              triggerClassName="size-11 shrink-0"
            />
          </div>
          <div className="flex items-center justify-between gap-3">
            <InvoiceStatusBadge status={invoice.status} />
            <span className="font-medium tabular-nums">{formatInvoiceCurrency(invoice.value)}</span>
          </div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-muted-foreground">Provedor</dt>
            <dd>{formatProviderName(invoice.provider)}</dd>
            <dt className="text-muted-foreground">Data</dt>
            <dd>{formatInvoiceDate(invoice.dateCreated, tz)}</dd>
            <dt className="text-muted-foreground">Vencimento</dt>
            <dd>{formatInvoiceDate(invoice.dueDate, tz)}</dd>
          </dl>
        </li>
      ))}
    </ul>
  )
}

function InvoiceTable({ invoices, clientId, tz, onCancel, onMarkPaidExternally }: InvoiceListProps) {
  return (
    <div className="hidden overflow-hidden rounded-md border lg:block" data-testid="invoice-table">
      <Table className="table-fixed">
        <TableHeader>
          <TableRow>
            <TableHead className="w-[24%] px-4">Fatura</TableHead>
            <TableHead className="w-[13%] px-4">Provedor</TableHead>
            <TableHead className="w-[12%] px-4">Data</TableHead>
            <TableHead className="w-[12%] px-4">Vencimento</TableHead>
            <TableHead className="w-[13%] px-4 text-right">Valor</TableHead>
            <TableHead className="w-[18%] px-4">Status</TableHead>
            <TableHead className="w-[8%] px-4 text-right">Ações</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {invoices.map((invoice) => (
            <TableRow key={invoice.id}>
              <TableCell className="px-4">
                <p className="truncate font-medium" title={invoice.invoiceName}>
                  {invoice.invoiceName}
                </p>
                <InvoiceReference invoice={invoice} />
              </TableCell>
              <TableCell className="truncate px-4">{formatProviderName(invoice.provider)}</TableCell>
              <TableCell className="px-4 tabular-nums">{formatInvoiceDate(invoice.dateCreated, tz)}</TableCell>
              <TableCell className="px-4 tabular-nums">{formatInvoiceDate(invoice.dueDate, tz)}</TableCell>
              <TableCell className="px-4 text-right font-medium tabular-nums">
                {formatInvoiceCurrency(invoice.value)}
              </TableCell>
              <TableCell className="px-4">
                <InvoiceStatusBadge status={invoice.status} />
              </TableCell>
              <TableCell className="px-4 text-right">
                <BackofficeInvoiceActionsMenu
                  invoice={invoice}
                  clientId={clientId}
                  onCancel={onCancel}
                  onMarkPaidExternally={onMarkPaidExternally}
                />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

function InvoicesEmpty({ isFiltered, isIncomplete }: { isFiltered: boolean; isIncomplete: boolean }) {
  if (isIncomplete) {
    return <p className="text-sm text-muted-foreground">Nenhuma fatura entre as que puderam ser consultadas.</p>
  }
  return (
    <Empty className="p-6 md:p-8">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <ReceiptText aria-hidden />
        </EmptyMedia>
        <EmptyTitle className="text-base">
          {isFiltered ? "Nenhuma fatura com estes filtros" : "Nenhuma fatura para este cliente"}
        </EmptyTitle>
        <EmptyDescription>
          {isFiltered
            ? "Mude o status ou o período, ou limpe os filtros para ver todas."
            : "Adesões, renovações e compras aparecem aqui assim que a primeira cobrança é gerada."}
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  )
}

/** `planSlot` recebe o controle de plano do cliente, que pertence à tela e não às faturas. */
export function BackofficeClientInvoicesTab({ planSlot }: { planSlot?: ReactNode }) {
  const { tz } = useTimezone()
  const {
    masterId,
    invoices,
    invoicesPagination,
    invoiceFilters,
    invoicesSummary,
    invoicesIncompleteSources,
    invoicesError,
    isInvoicesLoading,
    isCancelingInvoice,
    isCancelingPendingAction,
    isMarkingInvoicePaidExternally,
    fetchInvoices,
    setInvoicesFilters,
    setInvoicesPage,
    cancelInvoice,
    cancelPendingAction,
    markInvoicePaidExternally,
  } = useBackofficeClientDetails()
  const [invoiceToCancel, setInvoiceToCancel] = useState<BackofficeClientInvoice | null>(null)
  const [invoiceToSettle, setInvoiceToSettle] = useState<BackofficeClientInvoice | null>(null)

  const isCanceling = isCancelingInvoice || isCancelingPendingAction
  const isFiltered = invoiceFilters.status !== "all" || invoiceFilters.period !== "all"
  const isIncomplete = invoicesIncompleteSources.length > 0

  async function handleCancel() {
    if (!invoiceToCancel || isCanceling) return
    try {
      const message = invoiceToCancel.pendingActionId
        ? await cancelPendingAction(invoiceToCancel.pendingActionId)
        : await cancelInvoice(invoiceToCancel.id)
      toast.success(message)
      setInvoiceToCancel(null)
    } catch (error) {
      toast.error(toUserToastMessage(error))
    }
  }

  function renderList() {
    if (invoicesError) {
      return (
        <Alert variant="destructive">
          <AlertTriangle className="size-4" aria-hidden />
          <AlertTitle>{invoicesError}</AlertTitle>
          <AlertDescription className="flex flex-col items-start gap-3">
            <span>Os dados do cliente continuam disponíveis nas outras abas.</span>
            <Button type="button" variant="outline" size="sm" className="max-lg:h-11" onClick={() => void fetchInvoices()}>
              <RotateCw data-icon="inline-start" />
              Tentar novamente
            </Button>
          </AlertDescription>
        </Alert>
      )
    }
    if (isInvoicesLoading) {
      return (
        <div className="flex flex-col gap-2" role="status" aria-label="Carregando faturas">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-12 w-full" />
          ))}
        </div>
      )
    }
    if (invoices.length === 0) return <InvoicesEmpty isFiltered={isFiltered} isIncomplete={isIncomplete} />

    const listProps: InvoiceListProps = {
      invoices,
      clientId: masterId,
      tz,
      onCancel: setInvoiceToCancel,
      onMarkPaidExternally: setInvoiceToSettle,
    }
    return (
      <div className="flex flex-col gap-3">
        <InvoiceCards {...listProps} />
        <InvoiceTable {...listProps} />
        {invoicesPagination.totalPages > 1 ? (
          <nav aria-label="Páginas de faturas" className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="max-lg:h-11"
              onClick={() => void setInvoicesPage(invoicesPagination.page - 1)}
              disabled={!invoicesPagination.hasPreviousPage}
            >
              Anterior
            </Button>
            <span className="text-xs text-muted-foreground">
              Página {invoicesPagination.page} de {invoicesPagination.totalPages}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="max-lg:h-11"
              onClick={() => void setInvoicesPage(invoicesPagination.page + 1)}
              disabled={!invoicesPagination.hasNextPage}
            >
              Próxima
            </Button>
          </nav>
        ) : null}
      </div>
    )
  }

  return (
    <Card>
      <CardHeader className="flex flex-col gap-4">
        {planSlot}

        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={invoiceFilters.status}
            onValueChange={(value) => void setInvoicesFilters({ status: value as BackofficeClientInvoiceFilters["status"] })}
            disabled={isInvoicesLoading}
          >
            <SelectTrigger className="w-full max-lg:h-11 sm:w-64" aria-label="Filtrar por status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUS_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={invoiceFilters.period}
            onValueChange={(value) => void setInvoicesFilters({ period: value as BackofficeClientInvoiceFilters["period"] })}
            disabled={isInvoicesLoading}
          >
            <SelectTrigger className="w-full max-lg:h-11 sm:w-52" aria-label="Filtrar por período">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PERIOD_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 max-lg:h-11"
            disabled={isInvoicesLoading || !isFiltered}
            onClick={() => void setInvoicesFilters({ status: "all", period: "all" })}
          >
            Limpar filtros
          </Button>
        </div>

        {invoicesError || isInvoicesLoading ? null : (
          <div className="flex flex-wrap items-center gap-2" data-testid="invoice-summary">
            <Badge variant="outline" className={INVOICE_SUMMARY_CLASSES.paid}>
              Pagas: {invoicesSummary.charged}
            </Badge>
            <Badge variant="outline" className={INVOICE_SUMMARY_CLASSES.upcoming}>
              A vencer: {invoicesSummary.upcoming}
            </Badge>
            <Badge variant="outline" className={INVOICE_SUMMARY_CLASSES.overdue}>
              Vencidas: {invoicesSummary.overdue}
            </Badge>
            <Badge variant="outline" className={INVOICE_SUMMARY_CLASSES.closed}>
              Canceladas e não concluídas: {invoicesSummary.closed}
            </Badge>
          </div>
        )}
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        {isIncomplete && !invoicesError && !isInvoicesLoading ? (
          <Alert className="border-semantic-warning-border bg-semantic-warning-surface">
            <AlertTriangle className="size-4" aria-hidden />
            <AlertTitle>Esta lista está incompleta</AlertTitle>
            <AlertDescription className="flex flex-col items-start gap-3">
              <span>
                Parte das cobranças não respondeu à consulta. Pode haver faturas que não aparecem aqui nem nas contagens.
              </span>
              <Button type="button" variant="outline" size="sm" className="max-lg:h-11" onClick={() => void fetchInvoices()}>
                <RotateCw data-icon="inline-start" />
                Consultar de novo
              </Button>
            </AlertDescription>
          </Alert>
        ) : null}
        {renderList()}
      </CardContent>

      <AlertDialog
        open={invoiceToCancel !== null}
        onOpenChange={(open) => {
          if (!open && !isCanceling) setInvoiceToCancel(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancelar esta fatura?</AlertDialogTitle>
            <AlertDialogDescription>
              {invoiceToCancel?.pendingActionId
                ? "A ação pendente será cancelada aqui. Se já houver cobrança aberta no provedor de pagamento, ela continua aberta lá e precisa ser cancelada manualmente. Essa ação não pode ser desfeita."
                : "A cobrança será cancelada primeiro no provedor de pagamento e, depois da confirmação, a fatura é marcada como cancelada aqui. Essa ação não pode ser desfeita."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isCanceling}>Voltar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(event) => {
                event.preventDefault()
                void handleCancel()
              }}
              disabled={isCanceling}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isCanceling ? "Cancelando..." : "Cancelar fatura"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <BackofficeExternalPaymentDialog
        open={invoiceToSettle !== null}
        acceptsProofFiles
        invoiceLabel={invoiceToSettle?.invoiceIdDisplay ?? null}
        isSubmitting={isMarkingInvoicePaidExternally}
        onOpenChange={(open) => {
          if (!open) setInvoiceToSettle(null)
        }}
        onConfirm={(input) => {
          if (!invoiceToSettle) return Promise.reject(new Error("Nenhuma fatura selecionada"))
          return markInvoicePaidExternally(invoiceToSettle.id, input)
        }}
      />
    </Card>
  )
}
