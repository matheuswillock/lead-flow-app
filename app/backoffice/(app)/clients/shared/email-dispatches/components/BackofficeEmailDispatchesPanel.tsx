"use client"

import { useState } from "react"
import { ChevronLeft, ChevronRight, Eye, History } from "lucide-react"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/reui/button"
import { Input } from "@/components/reui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/reui/select"
import { Skeleton } from "@/components/reui/skeleton"
import { LeadsDateFilter } from "@/app/[supabaseId]/components/leads-filters/LeadsDateFilter"
import { LeadsFiltersLayout } from "@/app/[supabaseId]/components/leads-filters/LeadsFiltersLayout"
import { LeadsMultiFilter } from "@/app/[supabaseId]/components/leads-filters/LeadsMultiFilter"
import { useTimezone } from "@/app/context/TimezoneContext"
import { formatIntimezone } from "@/lib/dates/formatters"
import {
  getBackofficeEmailCategoryLabel,
  getBackofficeEmailDispatchStatusBadgeClass,
  getBackofficeEmailDispatchStatusLabel,
  getBackofficeEmailProviderLabel,
  getBackofficeEmailRecipientKindLabel,
} from "@/lib/backoffice-email-dispatch"
import {
  useBackofficeEmailDispatches,
  type BackofficeEmailDispatchesScope,
} from "../hooks/useBackofficeEmailDispatches"
import { useBackofficeEmailDispatchPreview } from "../hooks/useBackofficeEmailDispatchPreview"
import type { BackofficeEmailDispatchItem } from "../types"
import { BackofficeEmailDispatchPreviewDialog } from "./BackofficeEmailDispatchPreviewDialog"

const STATUS_FILTER_OPTIONS = [
  { value: "queued", label: "Na fila" },
  { value: "sent", label: "Disparado" },
  { value: "delivered", label: "Entregue" },
  { value: "opened", label: "Aberto" },
  { value: "clicked", label: "Clicado" },
  { value: "bounced", label: "Recusado pelo provedor" },
  { value: "complained", label: "Marcado como spam" },
  { value: "failed", label: "Disparado com falha" },
  { value: "delivery_delayed", label: "Entrega atrasada" },
  { value: "suppressed", label: "Suprimido" },
]

const PROVIDER_FILTER_OPTIONS = [
  { value: "resend", label: "Resend" },
  { value: "google_calendar", label: "Google Calendar" },
]

const CATEGORY_FILTER_OPTIONS = [
  { value: "access_invite", label: "Convite de acesso" },
  { value: "access_reset", label: "Reset de senha" },
  { value: "invoice_notification", label: "Notificação de fatura" },
  { value: "adhesion_invite", label: "Convite de adesão" },
  { value: "adhesion_notification", label: "Adesão" },
  { value: "subscription_notification", label: "Assinatura e plano" },
  { value: "delinquency_reminder", label: "Cobrança / inadimplência" },
  { value: "schedule_invite", label: "Convite de agendamento" },
  { value: "welcome", label: "Boas-vindas" },
  { value: "operator_invite", label: "Convite de operador" },
  { value: "meeting_invite", label: "Convite de reunião" },
  { value: "account_deletion", label: "Exclusão de conta" },
  { value: "lead_notification", label: "Notificação de lead" },
  { value: "campaign", label: "Campanha Backoffice" },
  { value: "other", label: "Outro" },
]

function formatDispatchStatusLabel(item: BackofficeEmailDispatchItem): string {
  if (item.provider === "google_calendar" && item.status === "sent") {
    return "Enviado via Google Calendar"
  }
  return getBackofficeEmailDispatchStatusLabel(item.status)
}

function formatDispatchDate(item: BackofficeEmailDispatchItem, tz: string): string {
  const dateValue = item.sentAt ?? item.createdAt
  if (!dateValue) return "—"
  return formatIntimezone(new Date(dateValue), "dd/MM/yyyy HH:mm", tz)
}

interface BackofficeEmailDispatchesPanelProps {
  scope: BackofficeEmailDispatchesScope | null
  enabled?: boolean
  showRecipientProfile?: boolean
}

export function BackofficeEmailDispatchesPanel({
  scope,
  enabled = true,
  showRecipientProfile = false,
}: BackofficeEmailDispatchesPanelProps) {
  const { tz } = useTimezone()

  const {
    filters,
    searchInput,
    dateRange,
    page,
    pageSize,
    items,
    members,
    pagination,
    isLoading,
    error,
    hasActiveFilters,
    setPage,
    setPageSize,
    updateFilters,
    handleSearchChange,
    handleDateRangeChange,
    clearFilters,
  } = useBackofficeEmailDispatches(scope, enabled)

  const previewState = useBackofficeEmailDispatchPreview()

  return (
    <div className="flex flex-col gap-4">
      <LeadsFiltersLayout
        actions={
          hasActiveFilters ? (
            <Button type="button" variant="ghost" size="sm" onClick={clearFilters}>
              Limpar
            </Button>
          ) : null
        }
      >
        <Input
          value={searchInput}
          onChange={(event) => handleSearchChange(event.target.value)}
          placeholder="Buscar por assunto, campanha ou destinatário..."
          className="h-8 w-full min-w-[12rem] max-w-sm"
        />

        {showRecipientProfile && members.length > 1 ? (
          <Select
            value={filters.memberProfileId ?? "all"}
            onValueChange={(value) =>
              updateFilters({ memberProfileId: value === "all" ? null : value })
            }
          >
            <SelectTrigger className="h-8 w-full sm:w-[13rem]">
              <SelectValue placeholder="Todos os usuários" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os usuários</SelectItem>
              {members.map((member) => (
                <SelectItem key={member.id} value={member.id}>
                  {member.fullName || member.email}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}

        <LeadsMultiFilter
          title="Status"
          options={STATUS_FILTER_OPTIONS}
          selectedValues={filters.statuses}
          onChange={(values) =>
            updateFilters({
              statuses: values as typeof filters.statuses,
            })
          }
        />

        <LeadsMultiFilter
          title="Provedor"
          options={PROVIDER_FILTER_OPTIONS}
          selectedValues={filters.providers}
          onChange={(values) =>
            updateFilters({
              providers: values as typeof filters.providers,
            })
          }
        />

        <LeadsMultiFilter
          title="Categoria"
          options={CATEGORY_FILTER_OPTIONS}
          selectedValues={filters.categories}
          onChange={(values) =>
            updateFilters({
              categories: values as typeof filters.categories,
            })
          }
        />

        <LeadsDateFilter
          title="Data do disparo"
          value={dateRange}
          onChange={handleDateRangeChange}
        />
      </LeadsFiltersLayout>

      {isLoading ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : error ? (
        <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-md border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
          Nenhum e-mail encontrado com os filtros atuais.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full min-w-[60rem] text-sm">
            <thead className="bg-muted/40 text-left">
              <tr className="border-b">
                <th className="px-3 py-2 font-medium">Destinatário</th>
                <th className="px-3 py-2 font-medium">Assunto / E-mail</th>
                <th className="px-3 py-2 font-medium">Categoria</th>
                <th className="px-3 py-2 font-medium">Provedor</th>
                <th className="px-3 py-2 font-medium">Status</th>
                <th className="px-3 py-2 font-medium">Data</th>
                <th className="px-3 py-2 font-medium">Ações</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={`${item.source}-${item.id}`} className="border-b align-top last:border-0">
                  <td className="px-3 py-3">
                    <div className="flex flex-col gap-1">
                      {showRecipientProfile && item.profileName ? (
                        <span className="text-xs font-medium text-muted-foreground">
                          {item.profileName}
                        </span>
                      ) : null}
                      <span className="font-medium">{item.recipientEmail}</span>
                      <Badge variant="outline" className="w-fit">
                        {getBackofficeEmailRecipientKindLabel(item.recipientKind)}
                      </Badge>
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex flex-col gap-0.5">
                      <span className="font-medium">{item.subject}</span>
                      {item.campaignName ? (
                        <span className="text-xs text-muted-foreground">
                          Campanha: {item.campaignName}
                        </span>
                      ) : null}
                      {item.errorMessage ? (
                        <span className="text-xs text-destructive">{item.errorMessage}</span>
                      ) : null}
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    {getBackofficeEmailCategoryLabel(item.category)}
                  </td>
                  <td className="px-3 py-3">
                    {getBackofficeEmailProviderLabel(item.provider)}
                  </td>
                  <td className="px-3 py-3">
                    <Badge
                      variant="outline"
                      className={getBackofficeEmailDispatchStatusBadgeClass(item.status)}
                    >
                      {formatDispatchStatusLabel(item)}
                    </Badge>
                  </td>
                  <td className="whitespace-nowrap px-3 py-3">
                    {formatDispatchDate(item, tz)}
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="min-h-11 sm:min-h-0"
                        onClick={() => void previewState.openPreview(item.source, item.id)}
                      >
                        <Eye className="size-3.5" />
                        Ver e-mail
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="min-h-11 sm:min-h-0"
                        onClick={() => void previewState.openPreview(item.source, item.id)}
                      >
                        <History className="size-3.5" />
                        Eventos ({item.events.length})
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pagination ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">Linhas por página</span>
            <Select
              value={String(pageSize)}
              onValueChange={(value) => setPageSize(Number.parseInt(value, 10))}
            >
              <SelectTrigger className="h-8 w-[5rem]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="10">10</SelectItem>
                <SelectItem value="20">20</SelectItem>
                <SelectItem value="50">50</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="size-8"
              onClick={() => setPage(page - 1)}
              disabled={!pagination.hasPreviousPage || isLoading}
            >
              <ChevronLeft />
            </Button>
            <span className="text-sm text-muted-foreground">
              Página {pagination.page} de {pagination.totalPages}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="size-8"
              onClick={() => setPage(page + 1)}
              disabled={!pagination.hasNextPage || isLoading}
            >
              <ChevronRight />
            </Button>
          </div>
        </div>
      ) : null}

      <BackofficeEmailDispatchPreviewDialog
        open={previewState.open}
        onOpenChange={(nextOpen) => (!nextOpen ? previewState.closePreview() : null)}
        isLoading={previewState.isLoading}
        error={previewState.error}
        preview={previewState.preview}
      />
    </div>
  )
}
