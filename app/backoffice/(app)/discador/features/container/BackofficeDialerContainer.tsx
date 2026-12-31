"use client"

import { RefreshCw, ShieldAlert } from "lucide-react"
import { Badge } from "@/components/reui/badge"
import { Button } from "@/components/reui/button"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/reui/empty"
import { Skeleton } from "@/components/reui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/reui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/reui/tabs"
import { useBackofficeDialerContext } from "../context/BackofficeDialerContext"
import type { BackofficeDialerMatrixRow } from "../context/BackofficeDialerTypes"

const VERDICT_BADGE: Record<
  BackofficeDialerMatrixRow["verdict"],
  { readonly label: string; readonly variant: "success-light" | "warning-light" | "destructive-light" | "outline" }
> = {
  HEALTHY: { label: "Saudável", variant: "success-light" },
  ATTENTION: { label: "Atenção", variant: "warning-light" },
  CRITICAL: { label: "Crítico", variant: "destructive-light" },
  DISABLED: { label: "Desativado", variant: "outline" },
}

export function BackofficeDialerContainer() {
  const {
    isLoading,
    isMutating,
    errorMessage,
    overview,
    accounts,
    teams,
    matrix,
    refreshAll,
    toggleTeam,
    syncAccountPool,
  } = useBackofficeDialerContext()

  return (
    <div className="flex-1 min-w-0 flex flex-col">
      <div className="bg-grid">
        <div className="px-6 py-6 max-w-370 mx-auto w-full flex flex-col gap-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-col gap-1">
              <h1 className="font-display text-2xl font-bold leading-none tracking-tight">
                Discadora — Gestão Backoffice
              </h1>
              <p className="text-xs text-muted-foreground mt-1">
                Controle centralizado de contas, pool de licenças, times e matriz determinística.
              </p>
            </div>

            <Button
              type="button"
              variant="outline"
              className="min-h-11 gap-2"
              disabled={isLoading || isMutating}
              onClick={() => void refreshAll()}
            >
              <RefreshCw className={isLoading ? "size-4 animate-spin" : "size-4"} />
              Atualizar
            </Button>
          </div>

          {isLoading ? (
            <div className="flex flex-col gap-4">
              <Skeleton className="h-11 w-64" />
              <Skeleton className="h-64 w-full" />
            </div>
          ) : errorMessage ? (
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <ShieldAlert className="size-5" />
                </EmptyMedia>
                <EmptyTitle>Erro ao carregar gestão da discadora</EmptyTitle>
                <EmptyDescription>{errorMessage}</EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <>
              {overview ? (
                <div className="grid grid-cols-1 divide-y divide-border border-y border-border sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
                  <div className="flex flex-col gap-1 py-4 sm:pr-6">
                    <span className="text-xs text-muted-foreground">Contas ativas</span>
                    <span className="text-3xl font-bold tracking-tight tabular-nums">
                      {overview.activeAccountsCount} / {overview.accountsCount}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {overview.webhookAlerts.length} alerta(s) de webhook
                    </span>
                  </div>

                  <div className="flex flex-col gap-1 py-4 lg:px-6">
                    <span className="text-xs text-muted-foreground">Times habilitados</span>
                    <span className="text-3xl font-bold tracking-tight tabular-nums">
                      {overview.enabledTeamsCount} / {overview.teamsCount}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      Isolamento multi-tenant ativo
                    </span>
                  </div>

                  <div className="flex flex-col gap-1 py-4 sm:pr-6 lg:px-6">
                    <span className="text-xs text-muted-foreground">Licenças disponíveis</span>
                    <span className="text-3xl font-bold tracking-tight tabular-nums">
                      {overview.seatCounts.AVAILABLE}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      Pool total: {overview.seatCounts.total}
                    </span>
                  </div>

                  <div className="flex flex-col gap-1 py-4 lg:pl-6">
                    <span className="text-xs text-muted-foreground">Licenças em uso</span>
                    <span className="text-3xl font-bold tracking-tight tabular-nums">
                      {overview.seatCounts.ASSIGNED}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      Revogadas: {overview.seatCounts.REVOKED}
                    </span>
                  </div>
                </div>
              ) : null}

              <Tabs defaultValue="matriz" className="w-full">
                <TabsList className="flex min-h-11 flex-wrap gap-1">
                  <TabsTrigger value="matriz" className="min-h-11">
                    Matriz
                  </TabsTrigger>
                  <TabsTrigger value="projetos" className="min-h-11">
                    Projetos e Contas
                  </TabsTrigger>
                </TabsList>

                <TabsContent value="matriz" className="mt-4">
                  {matrix.length === 0 ? (
                    <Empty>
                      <EmptyHeader>
                        <EmptyTitle>Nenhum projeto configurado</EmptyTitle>
                        <EmptyDescription>
                          Configure ao menos um time na discadora para visualizar a matriz comparativa.
                        </EmptyDescription>
                      </EmptyHeader>
                    </Empty>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="text-center align-middle">Time / Projeto</TableHead>
                          <TableHead className="text-center align-middle">Assentos</TableHead>
                          <TableHead className="text-center align-middle">Ligações (7d)</TableHead>
                          <TableHead className="text-center align-middle">DMC</TableHead>
                          <TableHead className="text-center align-middle">Conversões</TableHead>
                          <TableHead className="text-center align-middle">Alertas Radar</TableHead>
                          <TableHead className="text-center align-middle">Veredito</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {matrix.map((row) => {
                          const verdict = VERDICT_BADGE[row.verdict]
                          return (
                            <TableRow key={row.teamId}>
                              <TableCell className="text-center align-middle font-medium">
                                {row.displayName}
                              </TableCell>
                              <TableCell className="text-center align-middle tabular-nums">
                                {row.assignedSeats}
                              </TableCell>
                              <TableCell className="text-center align-middle tabular-nums">
                                {row.totalCalls}
                              </TableCell>
                              <TableCell className="text-center align-middle tabular-nums">
                                {row.dmcCalls}
                              </TableCell>
                              <TableCell className="text-center align-middle tabular-nums">
                                {row.conversionCalls}
                              </TableCell>
                              <TableCell className="text-center align-middle tabular-nums">
                                {row.criticalAlerts} críticos / {row.warningAlerts} atenção
                              </TableCell>
                              <TableCell className="text-center align-middle">
                                <Badge variant={verdict.variant}>{verdict.label}</Badge>
                              </TableCell>
                            </TableRow>
                          )
                        })}
                      </TableBody>
                    </Table>
                  )}
                </TabsContent>

                <TabsContent value="projetos" className="mt-4 flex flex-col gap-6">
                  <div className="flex flex-col gap-3">
                    <h2 className="text-sm font-semibold">Contas Master da Discadora</h2>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Conta</TableHead>
                          <TableHead>Subdomínio</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead className="text-right">Ações</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {accounts.map((acc) => (
                          <TableRow key={acc.id}>
                            <TableCell className="font-medium">{acc.accountLabel}</TableCell>
                            <TableCell>{acc.subdomain}</TableCell>
                            <TableCell>
                              <Badge variant={acc.isActive ? "success-light" : "outline"}>
                                {acc.isActive ? "Ativa" : "Inativa"}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-right">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="min-h-11"
                                disabled={isMutating}
                                onClick={() => void syncAccountPool(acc.id)}
                              >
                                Sincronizar pool
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>

                  <div className="flex flex-col gap-3">
                    <h2 className="text-sm font-semibold">Times Configurados (Kill Switch)</h2>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Projeto</TableHead>
                          <TableHead>Campanhas</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead className="text-right">Controle</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {teams.map((team) => (
                          <TableRow key={team.id}>
                            <TableCell className="font-medium">
                              {team.displayName ?? `Time ${team.externalTeamId}`}
                            </TableCell>
                            <TableCell className="tabular-nums">
                              {team.externalCampaignIds.length}
                            </TableCell>
                            <TableCell>
                              <Badge variant={team.isEnabled ? "success-light" : "destructive-light"}>
                                {team.isEnabled ? "Habilitada" : "Desabilitada"}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-right">
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="min-h-11"
                                disabled={isMutating}
                                onClick={() => void toggleTeam(team.teamId, !team.isEnabled)}
                              >
                                {team.isEnabled ? "Desativar" : "Ativar"}
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </TabsContent>
              </Tabs>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
