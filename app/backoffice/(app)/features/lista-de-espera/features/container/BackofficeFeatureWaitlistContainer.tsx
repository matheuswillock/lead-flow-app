"use client"

import { Clock, Download, Loader2, RefreshCw, Search, Trash2, Users } from "lucide-react"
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
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/reui/empty"
import { Input } from "@/components/reui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/reui/select"
import { Separator } from "@/components/reui/separator"
import { Skeleton } from "@/components/reui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/reui/table"
import { cn } from "@/lib/utils"
import { useBackofficeFeatureWaitlist } from "../context/BackofficeFeatureWaitlistContext"
import type {
  BackofficeWaitlistEntryRecord,
  BackofficeWaitlistRoleFilter,
} from "../context/BackofficeFeatureWaitlistTypes"

function formatDateTimePtBr(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "—"
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(date)
}

function formatRoleLabel(role: string): string {
  return role === "master" ? "Master" : "Manager"
}

function escapeCsvCell(value: string | null | undefined): string {
  const normalized = (value ?? "").replace(/"/g, "\"\"")
  return `"${normalized}"`
}

function downloadEntriesCsv(entries: BackofficeWaitlistEntryRecord[], featureSlug: string) {
  const headers = [
    "Funcionalidade",
    "Slug",
    "Nome",
    "E-mail",
    "Telefone",
    "Conta",
    "Time",
    "Papel",
    "Observações",
    "Inscrito em",
  ]
  const rows = entries.map((entry) => [
    entry.featureName,
    entry.featureSlug,
    entry.userName,
    entry.userEmail,
    entry.contactPhone ?? "",
    entry.accountName ?? "",
    entry.teamName ?? "",
    formatRoleLabel(entry.requesterRole),
    entry.notes ?? "",
    formatDateTimePtBr(entry.createdAt),
  ])

  const csvContent = [
    headers.map(escapeCsvCell).join(";"),
    ...rows.map((row) => row.map(escapeCsvCell).join(";")),
  ].join("\n")

  const blob = new Blob([`\uFEFF${csvContent}`], { type: "text/csv;charset=utf-8;" })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = `lista-de-espera-${featureSlug || "funcionalidades"}.csv`
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
  URL.revokeObjectURL(url)
}

export function BackofficeFeatureWaitlistContainer() {
  const {
    features,
    selectedFeatureId,
    selectedFeature,
    filteredEntries,
    isLoading,
    isRemoving,
    canManage,
    searchQuery,
    roleFilter,
    entryToDelete,
    setSearchQuery,
    setRoleFilter,
    selectFeature,
    refresh,
    openDeleteDialog,
    closeDeleteDialog,
    confirmDelete,
  } = useBackofficeFeatureWaitlist()

  return (
    <div className="flex w-full flex-1 flex-col gap-6 p-4 md:p-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Lista de espera por funcionalidade
          </h1>
          <p className="text-sm text-muted-foreground">
            Acompanhe Masters e Managers interessados nas funcionalidades marcadas como Em breve.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => void refresh()}
            disabled={isLoading}
            className="max-lg:h-11"
          >
            <RefreshCw className={cn("size-4", isLoading && "animate-spin")} aria-hidden />
            Atualizar
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              downloadEntriesCsv(filteredEntries, selectedFeature?.slug ?? "funcionalidade")
            }
            disabled={filteredEntries.length === 0}
            className="max-lg:h-11"
          >
            <Download className="size-4" aria-hidden />
            Exportar CSV
          </Button>
        </div>
      </header>

      {isLoading && features.length === 0 ? (
        <div className="flex flex-wrap gap-2 border-b border-border pb-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <Skeleton key={index} className="h-10 w-44" />
          ))}
        </div>
      ) : features.length === 0 ? (
        <div className="border-t border-border pt-6">
          <p className="text-sm text-muted-foreground">
            Nenhuma funcionalidade configurada. Ative o toggle Em breve e Lista de espera em Funcionalidades para começar a captar interessados.
          </p>
        </div>
      ) : (
        <div
          role="tablist"
          aria-label="Funcionalidades com lista de espera"
          className="flex flex-wrap items-center gap-1 border-b border-border"
        >
          {features.map((feature) => {
            const isSelected = feature.id === selectedFeatureId
            return (
              <button
                key={feature.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => void selectFeature(feature.id)}
                className={cn(
                  "-mb-px flex cursor-pointer items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors max-lg:min-h-11",
                  isSelected
                    ? "border-primary text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                )}
              >
                <span>{feature.name}</span>
                <span className="rounded-full bg-muted px-2 py-0.5 text-xs tabular-nums text-muted-foreground">
                  {feature.entryCount}
                </span>
                {feature.waitlistEnabled ? (
                  <Badge
                    variant="secondary"
                    className="bg-primary/15 text-primary hover:bg-primary/15"
                  >
                    Em breve
                  </Badge>
                ) : (
                  <Badge variant="outline">Histórico</Badge>
                )}
                {!feature.isActive ? <Badge variant="outline">Inativa</Badge> : null}
              </button>
            )
          })}
        </div>
      )}

      <section className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-0.5">
            <h2 className="flex flex-wrap items-center gap-2 text-base font-semibold text-foreground">
              <span>
                {selectedFeature ? `Inscritos — ${selectedFeature.name}` : "Inscritos na lista de espera"}
              </span>
              {selectedFeature ? (
                <Badge variant="secondary" className="gap-1">
                  <Clock className="size-3" aria-hidden />
                  {filteredEntries.length}
                </Badge>
              ) : null}
            </h2>
            <p className="text-sm text-muted-foreground">
              {selectedFeature?.description?.trim() ||
                "Solicitações registradas pelos gestores para acesso antecipado."}
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Buscar por nome, e-mail, conta, time ou observação..."
              aria-label="Buscar inscrito na lista de espera"
              className="pl-9 max-lg:h-11"
            />
          </div>

          <Select
            value={roleFilter}
            onValueChange={(value) => setRoleFilter(value as BackofficeWaitlistRoleFilter)}
          >
            <SelectTrigger
              className="w-full sm:w-44 max-lg:h-11"
              aria-label="Filtrar por papel"
            >
              <SelectValue placeholder="Filtrar papel" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os papéis</SelectItem>
              <SelectItem value="master">Somente Master</SelectItem>
              <SelectItem value="manager">Somente Manager</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <Separator />

        {isLoading ? (
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-12 w-full" />
            ))}
          </div>
        ) : filteredEntries.length === 0 ? (
          <Empty className="border-none py-10">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Users className="size-5" aria-hidden />
              </EmptyMedia>
              <EmptyTitle>Nenhum inscrito encontrado</EmptyTitle>
              <EmptyDescription>
                Quando Masters ou Managers entrarem na lista de espera desta funcionalidade, os registros aparecerão aqui.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <>
            <div className="hidden rounded-md border border-border md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Solicitante</TableHead>
                    <TableHead>Conta / Time</TableHead>
                    <TableHead>Papel</TableHead>
                    <TableHead>WhatsApp</TableHead>
                    <TableHead>Observação</TableHead>
                    <TableHead>Inscrito em</TableHead>
                    {canManage ? <TableHead className="text-right">Ações</TableHead> : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredEntries.map((entry) => (
                    <TableRow key={entry.id}>
                      <TableCell>
                        <div className="flex flex-col">
                          <span className="font-medium text-foreground">{entry.userName}</span>
                          <span className="text-xs text-muted-foreground">{entry.userEmail}</span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col">
                          <span className="text-sm text-foreground">
                            {entry.teamName || "Sem time"}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {entry.accountName || "Conta não informada"}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={entry.requesterRole === "master" ? "default" : "secondary"}
                        >
                          {formatRoleLabel(entry.requesterRole)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {entry.contactPhone?.trim() || "—"}
                      </TableCell>
                      <TableCell className="max-w-60">
                        <span
                          className="block truncate text-sm text-muted-foreground"
                          title={entry.notes ?? undefined}
                        >
                          {entry.notes?.trim() || "—"}
                        </span>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {formatDateTimePtBr(entry.createdAt)}
                      </TableCell>
                      {canManage ? (
                        <TableCell className="text-right">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => openDeleteDialog(entry)}
                            aria-label={`Remover ${entry.userName} da lista de espera`}
                          >
                            <Trash2 className="size-4 text-destructive" />
                          </Button>
                        </TableCell>
                      ) : null}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <div className="divide-y divide-border md:hidden">
              {filteredEntries.map((entry) => (
                <div key={entry.id} className="flex flex-col gap-2.5 py-4 first:pt-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-foreground">{entry.userName}</p>
                      <p className="truncate text-xs text-muted-foreground">{entry.userEmail}</p>
                    </div>
                    <Badge
                      variant={entry.requesterRole === "master" ? "default" : "secondary"}
                      className="shrink-0"
                    >
                      {formatRoleLabel(entry.requesterRole)}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-muted-foreground">Time:</span>{" "}
                      <span className="font-medium text-foreground">{entry.teamName || "—"}</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground">WhatsApp:</span>{" "}
                      <span className="font-medium text-foreground">
                        {entry.contactPhone || "—"}
                      </span>
                    </div>
                  </div>

                  {entry.notes?.trim() ? (
                    <p className="text-xs leading-relaxed text-muted-foreground">{entry.notes}</p>
                  ) : null}

                  <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span>{formatDateTimePtBr(entry.createdAt)}</span>
                    {canManage ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => openDeleteDialog(entry)}
                        className="max-lg:h-11 text-destructive hover:text-destructive"
                      >
                        <Trash2 className="size-4" aria-hidden />
                        Remover
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      <AlertDialog
        open={Boolean(entryToDelete)}
        onOpenChange={(open) => {
          if (!open) closeDeleteDialog()
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover inscrição da lista de espera?</AlertDialogTitle>
            <AlertDialogDescription>
              {entryToDelete
                ? `A inscrição de ${entryToDelete.userName} em ${entryToDelete.featureName} será removida permanentemente.`
                : "Confirme a remoção do registro."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isRemoving} className="max-lg:h-11">
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                void confirmDelete()
              }}
              disabled={isRemoving}
              className="max-lg:h-11 bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isRemoving ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                  Removendo...
                </>
              ) : (
                "Remover inscrição"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
