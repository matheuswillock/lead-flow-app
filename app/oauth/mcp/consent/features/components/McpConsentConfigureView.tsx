"use client";

import { AlertCircle, Check, Search, X } from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/reui/accordion";
import { Badge } from "@/components/reui/badge";
import { Button } from "@/components/reui/button";
import { Checkbox } from "@/components/reui/checkbox";
import { Field, FieldGroup } from "@/components/reui/field";
import { Input } from "@/components/reui/input";
import { Label } from "@/components/reui/label";
import { Separator } from "@/components/reui/separator";
import { cn } from "@/lib/utils";
import {
  ALL_MCP_SCOPES,
  MCP_SCOPE_DEFINITIONS,
  READ_ONLY_MCP_SCOPES,
  getInitials,
  getTeamToneClass,
} from "../context/mcpConsentHelpers";
import type { McpOAuthRequestContext, McpScopeId, McpTeamOption } from "../context/McpConsentTypes";

interface McpConsentConfigureViewProps {
  oauth: McpOAuthRequestContext;
  focusTeam: McpTeamOption | null;
  accessibleTeams: McpTeamOption[];
  filteredTeams: McpTeamOption[];
  draftAllTeams: boolean;
  draftSelectedTeamIds: string[];
  draftScopes: McpScopeId[];
  configureSearchQuery: string;
  onConfigureSearchQueryChange: (value: string) => void;
  onToggleDraftAllTeams: (checked: boolean) => void;
  onToggleDraftTeam: (teamId: string) => void;
  onToggleDraftScope: (scopeId: McpScopeId) => void;
  onApplyScopePreset: (scopes: readonly McpScopeId[]) => void;
  onRevokeAll: () => void;
  onBack: () => void;
  onSave: () => void;
  hasChanges: boolean;
  isValid: boolean;
}

export function McpConsentConfigureView({
  oauth,
  focusTeam,
  accessibleTeams,
  filteredTeams,
  draftAllTeams,
  draftSelectedTeamIds,
  draftScopes,
  configureSearchQuery,
  onConfigureSearchQueryChange,
  onToggleDraftAllTeams,
  onToggleDraftTeam,
  onToggleDraftScope,
  onApplyScopePreset,
  onRevokeAll,
  onBack,
  onSave,
  hasChanges,
  isValid,
}: McpConsentConfigureViewProps) {
  const selectedTeams = accessibleTeams.filter((team) => draftSelectedTeamIds.includes(team.id));
  const requestedSet = new Set(oauth.requestedScopes);
  const availableScopes = MCP_SCOPE_DEFINITIONS.filter((def) => requestedSet.has(def.id));

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex flex-1 flex-col gap-5 p-6 pt-0 sm:p-8 sm:pt-0">
        <div className="flex flex-col gap-1">
          <h2 className="text-base font-semibold tracking-tight text-foreground">
            Configurar {oauth.clientName}
            {focusTeam ? ` · ${focusTeam.name}` : " nos seus times"}
          </h2>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Selecione pelo menos um time ou permita acesso a todos os times atuais e futuros.
          </p>
        </div>

        <button
          type="button"
          role="checkbox"
          aria-checked={draftAllTeams}
          onClick={() => onToggleDraftAllTeams(!draftAllTeams)}
          className="flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-border bg-surface-1 px-4 py-3 text-left transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="flex flex-col gap-0.5">
            <span className="text-sm font-medium text-foreground">
              Acesso a todos os times atuais e futuros
            </span>
            <span className="text-xs text-muted-foreground">
              Autoriza todos os times ativos e novos times criados na conta.
            </span>
          </span>
          <span
            aria-hidden="true"
            className={cn(
              "flex size-4 shrink-0 items-center justify-center rounded-sm border shadow-xs transition-colors",
              draftAllTeams
                ? "border-primary bg-primary text-primary-foreground"
                : "border-primary bg-transparent",
            )}
          >
            {draftAllTeams ? <Check className="size-3.5" /> : null}
          </span>
        </button>

        {draftAllTeams ? (
          <div
            role="status"
            className="rounded-xl border border-semantic-success-border bg-semantic-success-surface px-4 py-3 text-xs leading-relaxed text-semantic-success"
          >
            Todos os {accessibleTeams.length}{" "}
            {accessibleTeams.length === 1 ? "time ativo" : "times ativos"} e futuros times da sua
            conta serão autorizados ao salvar.
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <div
              aria-label="Times selecionados"
              className="flex min-h-13 flex-wrap items-center gap-2 rounded-xl border border-border bg-card p-2.5"
            >
              {selectedTeams.length === 0 ? (
                <span className="px-1.5 text-xs text-muted-foreground">
                  Nenhum time selecionado · escolha na lista abaixo
                </span>
              ) : (
                selectedTeams.map((team) => (
                  <button
                    key={team.id}
                    type="button"
                    onClick={() => onToggleDraftTeam(team.id)}
                    aria-label={`Remover ${team.name}`}
                    className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-border bg-surface-1 px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold",
                        getTeamToneClass(team.id),
                      )}
                    >
                      {getInitials(team.name)}
                    </span>
                    <span className="max-w-44 truncate">{team.name}</span>
                    <X aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
                  </button>
                ))
              )}
            </div>

            {accessibleTeams.length > 4 ? (
              <FieldGroup className="gap-2">
                <Field>
                  <div className="relative flex items-center">
                    <Search
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3 size-4 text-muted-foreground"
                    />
                    <Input
                      type="search"
                      value={configureSearchQuery}
                      onChange={(event) => onConfigureSearchQueryChange(event.target.value)}
                      placeholder="Filtrar times disponíveis"
                      aria-label="Filtrar times disponíveis"
                      className="min-h-11 pl-9 pr-11"
                    />
                    {configureSearchQuery ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="absolute right-0 size-11 text-muted-foreground hover:text-foreground"
                        aria-label="Limpar filtro"
                        onClick={() => onConfigureSearchQueryChange("")}
                      >
                        <X />
                      </Button>
                    ) : null}
                  </div>
                </Field>
              </FieldGroup>
            ) : null}

            <div
              role="list"
              aria-label="Escolher times específicos"
              className="flex max-h-52 flex-col gap-1 overflow-y-auto rounded-xl border border-border bg-card p-1.5"
            >
              {filteredTeams.length === 0 ? (
                <p className="px-3 py-3 text-xs text-muted-foreground">
                  Nenhum time disponível encontrado.
                </p>
              ) : (
                filteredTeams.map((team) => {
                  const isSelected = draftSelectedTeamIds.includes(team.id);
                  return (
                    <div key={team.id} role="listitem">
                      <button
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => onToggleDraftTeam(team.id)}
                        className={cn(
                          "flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          isSelected ? "bg-surface-2" : "hover:bg-surface-1",
                        )}
                      >
                        <span className="flex min-w-0 flex-1 items-center gap-3">
                          <span
                            aria-hidden="true"
                            className={cn(
                              "flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold",
                              getTeamToneClass(team.id),
                            )}
                          >
                            {getInitials(team.name)}
                          </span>
                          <span className="flex min-w-0 flex-1 flex-col">
                            <span className="truncate text-sm font-medium text-foreground">
                              {team.name}
                            </span>
                            <span className="truncate text-[11px] text-muted-foreground">
                              {team.roleLabel}
                            </span>
                          </span>
                        </span>

                        {isSelected ? (
                          <Check
                            aria-hidden="true"
                            className="size-4 shrink-0 text-semantic-success"
                          />
                        ) : null}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        <Accordion type="single" collapsible className="w-full rounded-xl border border-border px-3">
          <AccordionItem value="scopes" className="border-b-0">
            <AccordionTrigger className="min-h-11 min-w-0 gap-3 py-2.5 hover:no-underline">
              <span className="flex min-w-0 flex-1 items-center gap-2 text-xs font-medium text-foreground">
                <span className="min-w-0 leading-snug">Escopos concedidos aos times</span>
                <Badge variant="secondary" className="shrink-0 tabular-nums">
                  {draftScopes.length}
                </Badge>
              </span>
            </AccordionTrigger>
            <AccordionContent className="pb-3">
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11 text-xs"
                    onClick={() => onApplyScopePreset(READ_ONLY_MCP_SCOPES)}
                  >
                    Somente leitura
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11 text-xs"
                    onClick={() => onApplyScopePreset(ALL_MCP_SCOPES)}
                  >
                    Leitura e escrita
                  </Button>
                </div>

                <div className="flex flex-col gap-1.5">
                  {availableScopes.map((definition) => {
                    const checked = draftScopes.includes(definition.id);
                    const locked = definition.id === "teams:read";
                    const checkboxId = `configure-scope-${definition.id}`;

                    return (
                      <Label
                        key={definition.id}
                        htmlFor={checkboxId}
                        className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border border-border bg-surface-1 p-2.5 font-normal hover:bg-surface-2"
                      >
                        <Checkbox
                          id={checkboxId}
                          checked={checked}
                          disabled={locked}
                          onCheckedChange={() => onToggleDraftScope(definition.id)}
                          className="mt-0.5"
                        />
                        <span className="flex flex-1 flex-col gap-0.5">
                          <span className="text-xs font-semibold text-foreground">
                            {definition.title}
                          </span>
                          <span className="text-[11px] leading-relaxed text-muted-foreground">
                            {definition.description}
                          </span>
                        </span>
                      </Label>
                    );
                  })}
                </div>
              </div>
            </AccordionContent>
          </AccordionItem>
        </Accordion>

        <div className="flex flex-col gap-3 rounded-xl border border-semantic-danger-border bg-semantic-danger-surface p-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5 text-xs text-foreground">
            <AlertCircle
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0 text-semantic-danger"
            />
            <p className="leading-relaxed">
              Revogar remove a autorização de todos os times selecionados nesta conexão.
            </p>
          </div>
          <Button
            type="button"
            variant="destructive"
            className="min-h-11 shrink-0"
            onClick={onRevokeAll}
          >
            Revogar acesso
          </Button>
        </div>
      </div>

      <Separator />

      <div className="flex flex-col-reverse items-stretch gap-3 bg-surface-1 px-6 py-4 sm:flex-row sm:items-center sm:px-8">
        <Button type="button" variant="outline" className="min-h-11 flex-1" onClick={onBack}>
          Voltar
        </Button>

        <Button
          type="button"
          variant="default"
          className="min-h-11 flex-1 rounded-2xl"
          disabled={!hasChanges || !isValid}
          onClick={onSave}
        >
          Salvar alterações
        </Button>
      </div>
    </div>
  );
}
