"use client";

import {
  Check,
  CheckCircle2,
  Info,
  Lock,
  Search,
  X,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/reui/badge";
import { Button } from "@/components/reui/button";
import { Field, FieldGroup } from "@/components/reui/field";
import { Input } from "@/components/reui/input";
import { Separator } from "@/components/reui/separator";
import { cn } from "@/lib/utils";
import { getInitials, getTeamToneClass } from "../context/mcpConsentHelpers";
import type {
  McpAuthorizedTeamPayload,
  McpConsentPanelView,
  McpConsentSubmissionResult,
  McpOAuthRequestContext,
  McpScopeDefinition,
  McpScopeId,
  McpTeamAuthorizationMap,
  McpTeamOption,
} from "../context/McpConsentTypes";
import { McpConsentConfigureView } from "./McpConsentConfigureView";
import { McpConsentPermissionsSection } from "./McpConsentPermissionsSection";

interface McpConsentRightPanelProps {
  oauth: McpOAuthRequestContext;
  teams: McpTeamOption[];
  accessibleTeams: McpTeamOption[];
  filteredTeams: McpTeamOption[];
  configureFilteredTeams: McpTeamOption[];
  authorizations: McpTeamAuthorizationMap;
  authorizedTeams: McpAuthorizedTeamPayload[];
  allCurrentAndFutureTeams: boolean;
  panelView: McpConsentPanelView;
  configureFocusTeam: McpTeamOption | null;
  draftAllTeams: boolean;
  draftSelectedTeamIds: string[];
  draftScopes: McpScopeId[];
  configureSearchQuery: string;
  onConfigureSearchQueryChange: (value: string) => void;
  hasConfigureChanges: boolean;
  isConfigureValid: boolean;
  writePermissions: { scopes: McpScopeDefinition[]; operationsCount: number };
  readPermissions: { scopes: McpScopeDefinition[]; operationsCount: number };
  searchQuery: string;
  onSearchQueryChange: (value: string) => void;
  onToggleAllTeamsQuick: (checked: boolean) => void;
  onToggleTeam: (team: McpTeamOption) => void;
  onOpenConfigure: (team?: McpTeamOption) => void;
  onBackFromConfigure: () => void;
  onToggleDraftAllTeams: (checked: boolean) => void;
  onToggleDraftTeam: (teamId: string) => void;
  onToggleDraftScope: (scopeId: McpScopeId) => void;
  onApplyDraftScopePreset: (scopes: readonly McpScopeId[]) => void;
  onRevokeAllFromConfigure: () => void;
  onSaveConfigure: () => void;
  onAuthorize: () => void;
  onDeny: () => void;
  onResetDecision: () => void;
  canAuthorize: boolean;
  isSubmitting: boolean;
  submissionResult: McpConsentSubmissionResult | null;
}

export function McpConsentRightPanel({
  oauth,
  teams,
  accessibleTeams,
  filteredTeams,
  configureFilteredTeams,
  authorizations,
  authorizedTeams,
  allCurrentAndFutureTeams,
  panelView,
  configureFocusTeam,
  draftAllTeams,
  draftSelectedTeamIds,
  draftScopes,
  configureSearchQuery,
  onConfigureSearchQueryChange,
  hasConfigureChanges,
  isConfigureValid,
  writePermissions,
  readPermissions,
  searchQuery,
  onSearchQueryChange,
  onToggleAllTeamsQuick,
  onToggleTeam,
  onOpenConfigure,
  onBackFromConfigure,
  onToggleDraftAllTeams,
  onToggleDraftTeam,
  onToggleDraftScope,
  onApplyDraftScopePreset,
  onRevokeAllFromConfigure,
  onSaveConfigure,
  onAuthorize,
  onDeny,
  onResetDecision,
  canAuthorize,
  isSubmitting,
  submissionResult,
}: McpConsentRightPanelProps) {
  return (
    <section aria-label="Permissões e seleção de times" className="flex min-w-0 flex-col">
      <div className="flex flex-col gap-6 p-6 sm:p-8">
        {oauth.isPreviewMode ? (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-lg border border-semantic-info-border bg-semantic-info-surface px-3.5 py-2.5 text-xs text-semantic-info"
          >
            <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <p className="leading-relaxed">
              Modo de pré-visualização · acessado diretamente sem parâmetros de um cliente OAuth.
            </p>
          </div>
        ) : null}

        <McpConsentPermissionsSection
          writePermissions={writePermissions}
          readPermissions={readPermissions}
        />

        <Separator />
      </div>

      {panelView === "configure" ? (
        <McpConsentConfigureView
          oauth={oauth}
          focusTeam={configureFocusTeam}
          accessibleTeams={accessibleTeams}
          filteredTeams={configureFilteredTeams}
          draftAllTeams={draftAllTeams}
          draftSelectedTeamIds={draftSelectedTeamIds}
          draftScopes={draftScopes}
          configureSearchQuery={configureSearchQuery}
          onConfigureSearchQueryChange={onConfigureSearchQueryChange}
          onToggleDraftAllTeams={onToggleDraftAllTeams}
          onToggleDraftTeam={onToggleDraftTeam}
          onToggleDraftScope={onToggleDraftScope}
          onApplyScopePreset={onApplyDraftScopePreset}
          onRevokeAll={onRevokeAllFromConfigure}
          onBack={onBackFromConfigure}
          onSave={onSaveConfigure}
          hasChanges={hasConfigureChanges}
          isValid={isConfigureValid}
        />
      ) : (
        <>
          <div className="flex flex-1 flex-col gap-3 px-6 pb-6 sm:px-8 sm:pb-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-foreground">
                Autorize pelo menos um time
              </h2>
              {allCurrentAndFutureTeams && accessibleTeams.length > 0 ? (
                <span className="text-xs font-medium text-semantic-success">
                  Todos os times atuais e futuros
                </span>
              ) : authorizedTeams.length > 0 ? (
                <span className="text-xs font-medium text-muted-foreground tabular-nums">
                  {authorizedTeams.length}{" "}
                  {authorizedTeams.length === 1 ? "time autorizado" : "times autorizados"}
                </span>
              ) : null}
            </div>

            {accessibleTeams.length > 0 ? (
              <button
                type="button"
                role="checkbox"
                aria-checked={allCurrentAndFutureTeams}
                onClick={() => onToggleAllTeamsQuick(!allCurrentAndFutureTeams)}
                className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-border bg-surface-1 px-3.5 py-2.5 text-left transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="text-xs font-medium text-foreground">
                  Acesso a todos os times atuais e futuros
                </span>
                <span
                  aria-hidden="true"
                  className={cn(
                    "flex size-4 shrink-0 items-center justify-center rounded-sm border shadow-xs transition-colors",
                    allCurrentAndFutureTeams
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-primary bg-transparent",
                  )}
                >
                  {allCurrentAndFutureTeams ? <Check className="size-3.5" /> : null}
                </span>
              </button>
            ) : null}

            {teams.length > 0 ? (
              <FieldGroup className="gap-3">
                <Field>
                  <div className="relative flex items-center">
                    <Search
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3 size-4 text-muted-foreground"
                    />
                    <Input
                      type="search"
                      value={searchQuery}
                      onChange={(event) => onSearchQueryChange(event.target.value)}
                      placeholder="Buscar times"
                      aria-label="Buscar times"
                      className="min-h-11 pl-9 pr-11"
                    />
                    {searchQuery ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="absolute right-0 size-11 text-muted-foreground hover:text-foreground"
                        aria-label="Limpar busca"
                        onClick={() => onSearchQueryChange("")}
                      >
                        <X />
                      </Button>
                    ) : null}
                  </div>
                </Field>
              </FieldGroup>
            ) : null}

            {teams.length === 0 ? (
              <div className="flex flex-col items-start gap-2 rounded-xl border border-border bg-surface-1 p-4">
                <p className="text-sm font-medium text-foreground">
                  Nenhum time disponível na sua conta
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Você precisa participar de pelo menos um time ativo no Corretor Studio para
                  conectar um cliente MCP.
                </p>
              </div>
            ) : filteredTeams.length === 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface-1 p-4">
                <p className="text-sm text-muted-foreground">
                  Nenhum time encontrado para &ldquo;{searchQuery}&rdquo;.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  onClick={() => onSearchQueryChange("")}
                >
                  Limpar busca
                </Button>
              </div>
            ) : (
              <div
                role="list"
                aria-label="Lista de times disponíveis"
                className="flex max-h-72 flex-col gap-1 overflow-y-auto rounded-xl border border-border bg-card p-1.5"
              >
                {filteredTeams.map((team) => {
                  const auth = authorizations[team.id];
                  const isAuthorized = Boolean(
                    team.isAccessible && (allCurrentAndFutureTeams || auth?.selected),
                  );
                  const selectedScopes = auth?.scopes ?? [];
                  const hasReducedScopes = selectedScopes.length < oauth.requestedScopes.length;
                  const hasWriteScope = selectedScopes.some((scope) => scope.endsWith(":write"));
                  const customizedBadgeSuffix = !hasReducedScopes
                    ? ""
                    : hasWriteScope
                      ? " · Personalizado"
                      : " · Somente leitura";

                  return (
                    <div
                      key={team.id}
                      role="listitem"
                      className={cn(
                        "flex items-center justify-between gap-2 rounded-lg px-2 py-1 transition-colors",
                        isAuthorized ? "bg-surface-1" : "hover:bg-surface-1",
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => onToggleTeam(team)}
                        aria-pressed={isAuthorized}
                        className={cn(
                          "flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-md px-1.5 py-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          !team.isAccessible && "opacity-65",
                        )}
                      >
                        <span
                          aria-hidden="true"
                          className={cn(
                            "flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold",
                            getTeamToneClass(team.id),
                          )}
                        >
                          {getInitials(team.name)}
                        </span>

                        <span className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-row sm:items-center sm:gap-2">
                          <span className="truncate text-sm font-medium text-foreground">
                            {team.name}
                          </span>

                          {isAuthorized ? (
                            <Badge
                              variant="outline"
                              className="w-fit shrink-0 border-semantic-success-border bg-semantic-success-surface text-semantic-success"
                            >
                              Autorizado{customizedBadgeSuffix}
                            </Badge>
                          ) : !team.isAccessible ? (
                            <Badge
                              variant="outline"
                              className="w-fit shrink-0 border-semantic-warning-border bg-semantic-warning-surface text-semantic-warning"
                            >
                              <Lock aria-hidden="true" className="mr-1 size-3" />
                              Assinatura inativa
                            </Badge>
                          ) : null}
                        </span>
                      </button>

                      <Button
                        type="button"
                        variant="ghost"
                        className="min-h-11 shrink-0 px-3 text-xs font-medium text-muted-foreground hover:text-foreground"
                        disabled={!team.isAccessible}
                        onClick={() => onOpenConfigure(team)}
                      >
                        Configurar
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}

            {submissionResult ? (
              <div
                role="status"
                className={cn(
                  "flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 text-xs",
                  submissionResult.decision === "authorized"
                    ? "border-semantic-success-border bg-semantic-success-surface text-semantic-success"
                    : "border-border bg-surface-1 text-foreground",
                )}
              >
                <div className="flex min-w-0 flex-1 items-start gap-2.5">
                  {submissionResult.decision === "authorized" ? (
                    <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                  ) : (
                    <XCircle
                      aria-hidden="true"
                      className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                    />
                  )}
                  <div className="flex flex-col gap-0.5">
                    <p className="font-semibold">
                      {submissionResult.decision === "authorized"
                        ? "Autorização confirmada na prévia da tela"
                        : "Solicitação recusada"}
                    </p>
                    <p className="text-foreground">
                      {submissionResult.decision === "authorized"
                        ? submissionResult.allCurrentAndFutureTeams
                          ? `Todos os times atuais e futuros (${submissionResult.authorizedTeams.length} ativo${submissionResult.authorizedTeams.length === 1 ? "" : "s"}) — pronto para conectar ao fluxo OAuth 2.1.`
                          : `${submissionResult.authorizedTeams
                              .map((item) => item.teamName)
                              .join(" · ")} — pronto para conectar ao fluxo OAuth 2.1.`
                        : "Nenhum time foi liberado para o cliente MCP."}
                    </p>
                  </div>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11 shrink-0"
                  onClick={onResetDecision}
                >
                  Alterar escolha
                </Button>
              </div>
            ) : null}
          </div>

          <Separator />

          <div className="flex flex-col-reverse items-stretch gap-3 bg-surface-1 px-6 py-4 sm:flex-row sm:items-center sm:px-8">
            <Button
              type="button"
              variant="outline"
              className="min-h-11 flex-1"
              disabled={isSubmitting}
              onClick={onDeny}
            >
              Recusar
            </Button>

            <Button
              type="button"
              variant="default"
              className="min-h-11 flex-1 rounded-2xl"
              disabled={!canAuthorize}
              onClick={onAuthorize}
            >
              {isSubmitting ? "Autorizando..." : "Permitir acesso"}
            </Button>
          </div>
        </>
      )}
    </section>
  );
}
