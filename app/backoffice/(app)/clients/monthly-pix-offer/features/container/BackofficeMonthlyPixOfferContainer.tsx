"use client"

import { useMemo, useState } from "react"
import { RefreshCw, Search } from "lucide-react"
import { toast } from "@/components/smoothui/toast"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Switch } from "@/components/ui/switch"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { useBackofficeMonthlyPixOfferContext } from "../context/BackofficeMonthlyPixOfferContext"
import type { MonthlyPixOfferMasterItem } from "../context/BackofficeMonthlyPixOfferTypes"

function MasterTeamsCell({ teams }: { teams: MonthlyPixOfferMasterItem["teams"] }) {
  if (teams.length === 0) {
    return <span className="text-xs text-muted-foreground">Sem time ativo</span>
  }
  return (
    <div className="flex flex-wrap gap-1.5">
      {teams.map((team) => (
        <Badge key={team.id} variant="outline" className="font-normal">
          {team.name}
        </Badge>
      ))}
    </div>
  )
}

export function BackofficeMonthlyPixOfferContainer() {
  const { masters, isLoading, error, updatingProfileId, fetchMasters, toggleMaster } =
    useBackofficeMonthlyPixOfferContext()

  const [search, setSearch] = useState("")
  const [onlyEnabled, setOnlyEnabled] = useState(false)

  const enabledCount = useMemo(
    () => masters.filter((master) => master.hasMonthlyPixOffer).length,
    [masters],
  )

  const filteredMasters = useMemo(() => {
    const query = search.trim().toLowerCase()
    return masters.filter((master) => {
      if (onlyEnabled && !master.hasMonthlyPixOffer) return false
      if (!query) return true
      if (master.fullName.toLowerCase().includes(query)) return true
      return master.teams.some((team) => team.name.toLowerCase().includes(query))
    })
  }, [masters, onlyEnabled, search])

  const handleToggle = async (master: MonthlyPixOfferMasterItem, nextEnabled: boolean) => {
    const ok = await toggleMaster(master.profileId, nextEnabled)
    if (ok) {
      toast.success(
        nextEnabled
          ? `Plano mensal R$ 69,90 (PIX) liberado para ${master.fullName}.`
          : `Plano mensal R$ 69,90 (PIX) removido de ${master.fullName}.`,
      )
    } else {
      toast.error("Não foi possível atualizar a liberação do master.")
    }
  }

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight text-foreground md:text-2xl">
              Plano Mensal PIX (R$ 69,90)
            </h1>
            <Badge variant="secondary">{enabledCount} liberados</Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Defina quais masters visualizam o plano mensal do CRM por R$ 69,90 no PIX no checkout
            logado. Cartão de crédito e demais prazos seguem com os preços normais.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void fetchMasters()}
          disabled={isLoading}
          className="self-start max-md:min-h-11 max-md:px-4 sm:self-auto"
        >
          <RefreshCw data-icon="inline-start" className={isLoading ? "animate-spin" : undefined} />
          Atualizar
        </Button>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar por master ou time..."
            aria-label="Buscar por master ou time"
            className="pl-9 max-md:min-h-11"
          />
        </div>

        <Button
          type="button"
          variant={onlyEnabled ? "default" : "outline"}
          size="sm"
          aria-pressed={onlyEnabled}
          onClick={() => setOnlyEnabled((current) => !current)}
          className="self-start max-md:min-h-11 max-md:px-4 sm:self-auto"
        >
          {onlyEnabled ? "Mostrando apenas liberados" : "Mostrar apenas liberados"}
        </Button>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {error}
        </div>
      ) : null}

      {isLoading ? (
        <div className="flex flex-col gap-2">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : filteredMasters.length === 0 ? (
        <div className="rounded-lg border border-border bg-card p-6 text-center text-sm text-muted-foreground">
          Nenhum master encontrado para os filtros aplicados.
        </div>
      ) : (
        <>
          {/* Mobile: cards empilhados a partir de 360px */}
          <div className="flex flex-col gap-3 md:hidden">
            {filteredMasters.map((master) => {
              const isUpdating = updatingProfileId === master.profileId
              return (
                <div
                  key={master.profileId}
                  className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-foreground">{master.fullName}</p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant={master.hasMonthlyPixOffer ? "default" : "outline"}
                      disabled={Boolean(updatingProfileId)}
                      aria-pressed={master.hasMonthlyPixOffer}
                      aria-label={`Liberar plano mensal PIX para ${master.fullName}`}
                      onClick={() => void handleToggle(master, !master.hasMonthlyPixOffer)}
                      className="min-h-11 min-w-11 shrink-0 px-3"
                    >
                      {isUpdating
                        ? "Salvando..."
                        : master.hasMonthlyPixOffer
                          ? "Liberado"
                          : "Liberar"}
                    </Button>
                  </div>
                  <MasterTeamsCell teams={master.teams} />
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">Mensal R$ 69,90 (PIX)</span>
                    <Badge variant={master.hasMonthlyPixOffer ? "default" : "secondary"}>
                      {isUpdating
                        ? "Salvando..."
                        : master.hasMonthlyPixOffer
                          ? "Liberado"
                          : "Padrão"}
                    </Badge>
                  </div>
                </div>
              )
            })}
          </div>

          {/* Desktop: tabela */}
          <div className="hidden rounded-lg border border-border bg-card md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Master</TableHead>
                  <TableHead>Times</TableHead>
                  <TableHead className="w-32">Status</TableHead>
                  <TableHead className="w-40 text-right">Mensal R$ 69,90 (PIX)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredMasters.map((master) => {
                  const isUpdating = updatingProfileId === master.profileId
                  return (
                    <TableRow key={master.profileId}>
                      <TableCell className="font-medium text-foreground">
                        {master.fullName}
                      </TableCell>
                      <TableCell>
                        <MasterTeamsCell teams={master.teams} />
                      </TableCell>
                      <TableCell>
                        <Badge variant={master.hasMonthlyPixOffer ? "default" : "secondary"}>
                          {isUpdating
                            ? "Salvando..."
                            : master.hasMonthlyPixOffer
                              ? "Liberado"
                              : "Padrão"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end">
                          <Switch
                            checked={master.hasMonthlyPixOffer}
                            disabled={Boolean(updatingProfileId)}
                            aria-label={`Liberar plano mensal PIX para ${master.fullName}`}
                            onCheckedChange={(checked) => void handleToggle(master, checked)}
                          />
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        </>
      )}
    </div>
  )
}
