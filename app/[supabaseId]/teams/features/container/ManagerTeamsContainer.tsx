"use client";

import { Button } from "@/components/reui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/reui/alert";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/reui/tooltip";
import { Clock, RefreshCw } from "lucide-react";
import { DataTable } from "@/app/[supabaseId]/components/data-table/DataTable";
import { ReadOnlyActionGuard } from "@/app/[supabaseId]/components/ReadOnlyActionGuard";
import type { TeamSummary } from "@/app/context/TeamContext";
import { useTimezone } from "@/app/context/TimezoneContext";
import type { ManagerTeamTableRow } from "../types";
import { createColumns, MANAGER_TEAMS_HIDDEN_COLUMNS } from "./ManagerTeamsColumns";

interface ManagerTeamsContainerProps {
  teams: TeamSummary[];
  activeTeamId: string | null;
  switchingTeamId: string | null;
  cancelingPendingTeamId: string | null;
  settingDefaultTeamId: string | null;
  onSetActiveTeam: (teamId: string) => void;
  onSetDefaultTeam: (teamId: string) => void;
  onManageTeam: (teamId: string, teamName: string) => void;
  onViewPendingCheckout: (team: ManagerTeamTableRow) => void;
  onEditPendingPayment: (team: ManagerTeamTableRow) => void;
  onCancelPendingTeam: (team: ManagerTeamTableRow) => void;
  onRefreshTeams: () => void;
  onOpenCreateTeam: () => void;
  canManageTeams: boolean;
  /** Só o master paga o time pendente; o gerente que o criou vê que o pagamento está com o master. */
  canPayPending: boolean;
  canManageScheduleSettings: boolean;
  loading: boolean;
  error: string | null;
}

export function ManagerTeamsContainer({
  teams,
  activeTeamId,
  switchingTeamId,
  cancelingPendingTeamId,
  settingDefaultTeamId,
  onSetActiveTeam,
  onSetDefaultTeam,
  onManageTeam,
  onViewPendingCheckout,
  onEditPendingPayment,
  onCancelPendingTeam,
  onRefreshTeams,
  onOpenCreateTeam,
  canManageTeams,
  canPayPending,
  canManageScheduleSettings,
  loading,
  error,
}: ManagerTeamsContainerProps) {
  const { tz } = useTimezone();

  const tableData: ManagerTeamTableRow[] = teams.map((team) => ({
    id: team.id,
    name: team.name,
    masterId: team.masterId,
    isDefault: team.isDefault,
    role: team.role,
    functions: team.functions ?? [],
    createdAt: team.membershipCreatedAt,
    isAssociateAccount: team.isAssociateAccount ?? false,
    associateAccountName: team.associateAccountName ?? undefined,
    isPending: team.isPending ?? false,
    pendingPayment: team.pendingPayment ?? null,
  }));
  const pendingCount = tableData.filter((team) => {
    const status = (team.pendingPayment?.paymentStatus ?? "").toUpperCase();
    return status === "PENDING" || status === "FAILED";
  }).length;

  const ownAccountTeams = tableData.filter((team) => !team.isAssociateAccount && !team.isPending);
  const ownAccountTeamCount = ownAccountTeams.length;

  const columns = createColumns({
    tz,
    activeTeamId,
    switchingTeamId,
    cancelingPendingTeamId,
    settingDefaultTeamId,
    ownAccountTeamCount,
    onSetActiveTeam,
    onSetDefaultTeam,
    onViewPendingCheckout,
    onEditPendingPayment,
    onCancelPendingTeam,
    canManageTeams,
    canPayPending,
  });
  // Clicar na linha abre "Gerenciar" (configurações do time), quando a pessoa pode gerenciar.
  const canOpenTeam = (team: ManagerTeamTableRow) => !team.isPending && (canManageTeams || canManageScheduleSettings);

  return (
    <div className="container mx-auto py-6 px-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Gerenciar times</h1>
          <p className="text-muted-foreground">
            Gerencie os times aos quais você pertence e defina o time ativo.
            {pendingCount > 0 ? (
              <span className="inline-flex items-center gap-1 ml-2 text-yellow-600 dark:text-yellow-400">
                • {pendingCount} time{pendingCount > 1 ? "s" : ""} pendente{pendingCount > 1 ? "s" : ""}
              </span>
            ) : null}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={onRefreshTeams}
                disabled={loading}
                aria-label="Atualizar"
                className="max-lg:size-11!"
              >
                <RefreshCw className={loading ? "h-4 w-4 animate-spin" : "h-4 w-4"} />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Atualizar</TooltipContent>
          </Tooltip>
          <ReadOnlyActionGuard>
            <Button
              type="button"
              variant="outline"
              onClick={onOpenCreateTeam}
              disabled={!canManageTeams}
              className="max-lg:h-11!"
            >
              Criar time
            </Button>
          </ReadOnlyActionGuard>
        </div>
      </div>
      {pendingCount > 0 ? (
        <Alert className="border-yellow-200 bg-yellow-50 dark:bg-yellow-950 dark:border-yellow-800">
          <div className="flex items-center gap-3">
            <Clock className="h-5 w-5 text-yellow-600 dark:text-yellow-400" />
            <div className="flex-1">
              <AlertTitle className="text-yellow-800 dark:text-yellow-200 mb-1">
                {pendingCount} time{pendingCount > 1 ? "s" : ""} em processamento
              </AlertTitle>
              <AlertDescription className="text-yellow-700 dark:text-yellow-300 text-sm">
                {pendingCount > 1
                  ? "Os status dos times serão atualizados automaticamente após a confirmação dos pagamentos."
                  : "O status do time será atualizado automaticamente após a confirmação do pagamento."}
              </AlertDescription>
            </div>
            <RefreshCw className="h-4 w-4 text-yellow-600 dark:text-yellow-400 animate-spin" />
          </div>
        </Alert>
      ) : null}
      <div className="rounded-lg border border-border/60 bg-card p-6">
        {error ? (
          <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
            {error}
          </div>
        ) : (
          <DataTable
            columns={columns}
            data={tableData}
            loading={loading}
            getRowClassName={(row) => (row.isPending ? "opacity-70" : "")}
            onRowClick={(row) => {
              if (canOpenTeam(row)) onManageTeam(row.id, row.name);
            }}
            getRowLabel={(row) => `Gerenciar ${row.name}`}
            initialHiddenColumns={MANAGER_TEAMS_HIDDEN_COLUMNS}
            toolbar={{
              search: { columnId: "name", placeholder: "Buscar por nome ou e-mail..." },
              selectFilters: [
                {
                  columnId: "role",
                  placeholder: "Filtrar por nível",
                  options: [
                    { value: "all", label: "Todos os níveis" },
                    { value: "manager", label: "Manager" },
                    { value: "backoffice", label: "Backoffice" },
                    { value: "operator", label: "Operator" },
                  ],
                },
              ],
              dateRangeFilter: { columnId: "createdAt", title: "Data de Criação" },
              columnsToggle: { label: "Colunas" },
            }}
            loadingText="Carregando times..."
            emptyText="Nenhum time encontrado."
            countText={(count) => `${count} time(s) encontrado(s).`}
          />
        )}
      </div>
    </div>
  );
}
