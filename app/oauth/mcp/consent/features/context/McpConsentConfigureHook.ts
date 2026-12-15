"use client";

import { useCallback, useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { toast } from "sonner";
import {
  applyConfigureSelection,
  filterTeamsByQuery,
  setAllAccessibleTeamsSelection,
} from "./mcpConsentHelpers";
import type {
  McpConsentPanelView,
  McpConsentSubmissionResult,
  McpScopeId,
  McpTeamAuthorizationMap,
  McpTeamOption,
} from "./McpConsentTypes";

function areSetsEqual(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const setB = new Set(b);
  return a.every((item) => setB.has(item));
}

interface UseMcpConfigureDraftParams {
  teams: McpTeamOption[];
  accessibleTeams: McpTeamOption[];
  authorizations: McpTeamAuthorizationMap;
  allCurrentAndFutureTeams: boolean;
  currentSelectedTeamIds: string[];
  currentEffectiveScopes: McpScopeId[];
  requestedScopes: McpScopeId[];
  setAllCurrentAndFutureTeams: Dispatch<SetStateAction<boolean>>;
  setAuthorizations: Dispatch<SetStateAction<McpTeamAuthorizationMap>>;
  setSubmissionResult: Dispatch<SetStateAction<McpConsentSubmissionResult | null>>;
}

export function useMcpConfigureDraft({
  teams,
  accessibleTeams,
  authorizations,
  allCurrentAndFutureTeams,
  currentSelectedTeamIds,
  currentEffectiveScopes,
  requestedScopes,
  setAllCurrentAndFutureTeams,
  setAuthorizations,
  setSubmissionResult,
}: UseMcpConfigureDraftParams) {
  const [panelView, setPanelView] = useState<McpConsentPanelView>("overview");
  const [configureFocusTeamId, setConfigureFocusTeamId] = useState<string | null>(null);
  const [draftAllTeams, setDraftAllTeams] = useState(false);
  const [draftSelectedTeamIds, setDraftSelectedTeamIds] = useState<string[]>([]);
  const [draftScopes, setDraftScopes] = useState<McpScopeId[]>(requestedScopes);
  const [configureSearchQuery, setConfigureSearchQuery] = useState("");

  const configureFilteredTeams = useMemo(
    () => filterTeamsByQuery(accessibleTeams, configureSearchQuery),
    [accessibleTeams, configureSearchQuery],
  );

  const configureFocusTeam = useMemo(
    () => teams.find((team) => team.id === configureFocusTeamId) ?? null,
    [configureFocusTeamId, teams],
  );

  const handleOpenConfigure = useCallback(
    (team?: McpTeamOption) => {
      if (team && !team.isAccessible) {
        toast.warning("Ative a assinatura deste time para configurar permissões MCP.");
        return;
      }
      setConfigureFocusTeamId(team?.id ?? null);
      setDraftAllTeams(allCurrentAndFutureTeams);
      setDraftSelectedTeamIds(
        allCurrentAndFutureTeams ? accessibleTeams.map((item) => item.id) : currentSelectedTeamIds,
      );
      const initialScopes = team
        ? authorizations[team.id]?.scopes ?? currentEffectiveScopes
        : currentEffectiveScopes;
      setDraftScopes(Array.from(new Set<McpScopeId>(["teams:read", ...initialScopes])));
      setConfigureSearchQuery("");
      setPanelView("configure");
    },
    [
      accessibleTeams,
      allCurrentAndFutureTeams,
      authorizations,
      currentEffectiveScopes,
      currentSelectedTeamIds,
    ],
  );

  const handleBackFromConfigure = useCallback(() => {
    setPanelView("overview");
    setConfigureFocusTeamId(null);
    setConfigureSearchQuery("");
  }, []);

  const handleToggleDraftTeam = useCallback((teamId: string) => {
    setDraftSelectedTeamIds((prev) =>
      prev.includes(teamId) ? prev.filter((id) => id !== teamId) : [...prev, teamId],
    );
  }, []);

  const handleToggleDraftAllTeams = useCallback(
    (checked: boolean) => {
      setDraftAllTeams(checked);
      if (checked) {
        setDraftSelectedTeamIds(accessibleTeams.map((team) => team.id));
      }
    },
    [accessibleTeams],
  );

  const handleToggleDraftScope = useCallback((scopeId: McpScopeId) => {
    if (scopeId === "teams:read") return;
    setDraftScopes((prev) =>
      prev.includes(scopeId) ? prev.filter((item) => item !== scopeId) : [...prev, scopeId],
    );
  }, []);

  const handleApplyDraftScopePreset = useCallback(
    (presetScopes: readonly McpScopeId[]) => {
      const requestedSet = new Set(requestedScopes);
      const filtered = presetScopes.filter((id) => requestedSet.has(id));
      setDraftScopes(Array.from(new Set<McpScopeId>(["teams:read", ...filtered])));
    },
    [requestedScopes],
  );

  const hasConfigureChanges = useMemo(() => {
    if (draftAllTeams !== allCurrentAndFutureTeams) return true;
    if (!draftAllTeams && !areSetsEqual(draftSelectedTeamIds, currentSelectedTeamIds)) return true;
    if (!areSetsEqual(draftScopes, currentEffectiveScopes)) return true;
    return false;
  }, [
    allCurrentAndFutureTeams,
    currentEffectiveScopes,
    currentSelectedTeamIds,
    draftAllTeams,
    draftScopes,
    draftSelectedTeamIds,
  ]);

  const isConfigureValid = draftAllTeams || draftSelectedTeamIds.length > 0;

  const handleSaveConfigure = useCallback(() => {
    if (!isConfigureValid) return;
    setSubmissionResult(null);
    setAllCurrentAndFutureTeams(draftAllTeams);
    setAuthorizations((prev) =>
      applyConfigureSelection(prev, teams, {
        allCurrentAndFutureTeams: draftAllTeams,
        selectedTeamIds: draftSelectedTeamIds,
        scopes: draftScopes,
      }),
    );
    setPanelView("overview");
    setConfigureFocusTeamId(null);
    toast.success(
      draftAllTeams
        ? "Acesso configurado para todos os times atuais e futuros."
        : "Configuração de times salva.",
    );
  }, [
    draftAllTeams,
    draftScopes,
    draftSelectedTeamIds,
    isConfigureValid,
    setAllCurrentAndFutureTeams,
    setAuthorizations,
    setSubmissionResult,
    teams,
  ]);

  const handleRevokeAllFromConfigure = useCallback(() => {
    setSubmissionResult(null);
    setAllCurrentAndFutureTeams(false);
    setAuthorizations((prev) =>
      setAllAccessibleTeamsSelection(prev, teams, false, requestedScopes),
    );
    setPanelView("overview");
    setConfigureFocusTeamId(null);
    toast.info("Autorização dos times removida. Selecione ao menos um time para continuar.");
  }, [requestedScopes, setAllCurrentAndFutureTeams, setAuthorizations, setSubmissionResult, teams]);

  return {
    panelView,
    configureFocusTeam,
    configureFilteredTeams,
    draftAllTeams,
    draftSelectedTeamIds,
    draftScopes,
    configureSearchQuery,
    setConfigureSearchQuery,
    hasConfigureChanges,
    isConfigureValid,
    handleOpenConfigure,
    handleBackFromConfigure,
    handleToggleDraftTeam,
    handleToggleDraftAllTeams,
    handleToggleDraftScope,
    handleApplyDraftScopePreset,
    handleSaveConfigure,
    handleRevokeAllFromConfigure,
  };
}
