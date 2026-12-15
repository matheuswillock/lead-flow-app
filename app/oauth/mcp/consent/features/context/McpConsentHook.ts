"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { useAuth } from "@/app/context/AuthContext";
import { useMcpConfigureDraft } from "./McpConsentConfigureHook";
import {
  createInitialTeamAuthorizations,
  filterTeamsByQuery,
  getAuthorizedTeamsPayload,
  getScopeDefinitionsByCategory,
  parseMcpOAuthParams,
  setAllAccessibleTeamsSelection,
  toggleTeamAuthorization,
} from "./mcpConsentHelpers";
import type {
  McpConsentSubmissionResult,
  McpTeamAuthorizationMap,
  McpTeamOption,
  McpUserAccount,
} from "./McpConsentTypes";
import { isPkceOAuthFlow, mcpConsentService } from "../services/McpConsentService";
import type {
  IMcpConsentService,
  McpConsentBootstrapData,
} from "../services/IMcpConsentService";

export interface McpInitialSessionUser {
  supabaseId: string;
  email?: string | null;
}

function isNextRedirectError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const digest = (error as Error & { digest?: unknown }).digest;
  return (
    error.message === "NEXT_REDIRECT" ||
    (typeof digest === "string" && digest.startsWith("NEXT_REDIRECT"))
  );
}

export function useMcpConsentController(
  initialSessionUser: McpInitialSessionUser | null = null,
  initialBootstrap: McpConsentBootstrapData | null = null,
  service: IMcpConsentService = mcpConsentService,
) {
  const searchParams = useSearchParams();
  const { user, loading: authLoading } = useAuth();
  const resolvedSupabaseId = initialSessionUser?.supabaseId ?? user?.id ?? null;
  const resolvedEmail = initialSessionUser?.email ?? user?.email ?? null;
  const sessionResolving = !initialSessionUser && authLoading;

  const searchString = searchParams.toString();
  const parsedOauth = useMemo(
    () => parseMcpOAuthParams(new URLSearchParams(searchString)),
    [searchString],
  );
  const needsClientOAuthValidation = isPkceOAuthFlow(parsedOauth);
  const canHydrateSynchronously = Boolean(initialBootstrap && !needsClientOAuthValidation);
  const initialLoadKey =
    canHydrateSynchronously && resolvedSupabaseId ? `${resolvedSupabaseId}|${searchString}` : null;

  const [serverClientName, setServerClientName] = useState<string | null>(null);
  const [serverScopes, setServerScopes] = useState<typeof parsedOauth.requestedScopes | null>(null);
  const oauth = useMemo(
    () => ({
      ...parsedOauth,
      clientName: serverClientName || parsedOauth.clientName,
      requestedScopes: serverScopes ?? parsedOauth.requestedScopes,
    }),
    [parsedOauth, serverClientName, serverScopes],
  );

  const [account, setAccount] = useState<McpUserAccount | null>(() =>
    canHydrateSynchronously ? (initialBootstrap?.account ?? null) : null,
  );
  const [teams, setTeams] = useState<McpTeamOption[]>(() =>
    canHydrateSynchronously ? (initialBootstrap?.teams ?? []) : [],
  );
  const [authorizations, setAuthorizations] = useState<McpTeamAuthorizationMap>(() =>
    canHydrateSynchronously && initialBootstrap
      ? createInitialTeamAuthorizations(initialBootstrap.teams, parsedOauth.requestedScopes)
      : {},
  );
  const [allCurrentAndFutureTeams, setAllCurrentAndFutureTeams] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoading, setIsLoading] = useState(() => !canHydrateSynchronously);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSwitchingAccount, setIsSwitchingAccount] = useState(false);
  const [submissionResult, setSubmissionResult] = useState<McpConsentSubmissionResult | null>(null);

  const inFlightKeyRef = useRef<string | null>(null);
  const lastLoadedKeyRef = useRef<string | null>(initialLoadKey);
  const submitLockRef = useRef(false);

  const loadBootstrap = useCallback(
    async (force = false) => {
      if (sessionResolving) return;
      if (!resolvedSupabaseId) {
        setIsLoading(false);
        return;
      }

      const loadKey = `${resolvedSupabaseId}|${searchString}`;
      if (!force && (inFlightKeyRef.current === loadKey || lastLoadedKeyRef.current === loadKey)) {
        return;
      }

      inFlightKeyRef.current = loadKey;
      setIsLoading(true);
      setLoadError(null);

      try {
        const data = await service.loadConsentBootstrap(
          resolvedSupabaseId,
          resolvedEmail,
          parsedOauth,
          initialBootstrap,
        );
        const effectiveScopes = data.resolvedScopes ?? parsedOauth.requestedScopes;
        setServerClientName(data.resolvedClientName ?? null);
        setServerScopes(data.resolvedScopes ?? null);
        setAccount(data.account);
        setTeams(data.teams);
        setAuthorizations(createInitialTeamAuthorizations(data.teams, effectiveScopes));
        setAllCurrentAndFutureTeams(false);
        lastLoadedKeyRef.current = loadKey;
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : "Não foi possível carregar os dados da autorização.";
        setLoadError(message);
      } finally {
        if (inFlightKeyRef.current === loadKey) {
          inFlightKeyRef.current = null;
        }
        setIsLoading(false);
      }
    },
    [
      initialBootstrap,
      parsedOauth,
      resolvedEmail,
      resolvedSupabaseId,
      searchString,
      service,
      sessionResolving,
    ],
  );

  useEffect(() => {
    void loadBootstrap(false);
  }, [loadBootstrap]);

  const accessibleTeams = useMemo(
    () => teams.filter((team) => team.isAccessible),
    [teams],
  );
  const filteredTeams = useMemo(
    () => filterTeamsByQuery(teams, searchQuery),
    [teams, searchQuery],
  );
  const authorizedTeams = useMemo(
    () => getAuthorizedTeamsPayload(authorizations, teams, allCurrentAndFutureTeams),
    [allCurrentAndFutureTeams, authorizations, teams],
  );
  const currentSelectedTeamIds = useMemo(
    () =>
      teams
        .filter((team) => team.isAccessible && authorizations[team.id]?.selected)
        .map((team) => team.id),
    [authorizations, teams],
  );
  const currentEffectiveScopes = useMemo(() => {
    const firstAuthorized = authorizedTeams[0];
    if (firstAuthorized) return firstAuthorized.scopes;
    const firstTeamScopes = teams[0] ? authorizations[teams[0].id]?.scopes : undefined;
    return firstTeamScopes?.length ? firstTeamScopes : oauth.requestedScopes;
  }, [authorizedTeams, authorizations, oauth.requestedScopes, teams]);

  const configureDraft = useMcpConfigureDraft({
    teams,
    accessibleTeams,
    authorizations,
    allCurrentAndFutureTeams,
    currentSelectedTeamIds,
    currentEffectiveScopes,
    requestedScopes: oauth.requestedScopes,
    setAllCurrentAndFutureTeams,
    setAuthorizations,
    setSubmissionResult,
  });

  const writePermissions = useMemo(
    () => getScopeDefinitionsByCategory(oauth.requestedScopes, "write"),
    [oauth.requestedScopes],
  );
  const readPermissions = useMemo(
    () => getScopeDefinitionsByCategory(oauth.requestedScopes, "read"),
    [oauth.requestedScopes],
  );

  const handleToggleAllTeamsQuick = useCallback(
    (checked: boolean) => {
      if (accessibleTeams.length === 0) {
        toast.warning("Nenhum time com assinatura ativa disponível para autorizar.");
        return;
      }
      setSubmissionResult(null);
      setAllCurrentAndFutureTeams(checked);
      setAuthorizations((prev) =>
        setAllAccessibleTeamsSelection(prev, teams, checked, oauth.requestedScopes),
      );
    },
    [accessibleTeams.length, oauth.requestedScopes, teams],
  );

  const handleToggleTeam = useCallback(
    (team: McpTeamOption) => {
      if (!team.isAccessible) {
        toast.warning("Este time está com a assinatura inativa e não pode ser autorizado.");
        return;
      }
      setSubmissionResult(null);
      if (allCurrentAndFutureTeams) {
        setAllCurrentAndFutureTeams(false);
        setAuthorizations((prev) => {
          const allSelected = setAllAccessibleTeamsSelection(
            prev,
            teams,
            true,
            oauth.requestedScopes,
          );
          return toggleTeamAuthorization(allSelected, team, oauth.requestedScopes);
        });
        return;
      }
      setAuthorizations((prev) => toggleTeamAuthorization(prev, team, oauth.requestedScopes));
    },
    [allCurrentAndFutureTeams, oauth.requestedScopes, teams],
  );

  const handleSwitchAccount = useCallback(async () => {
    if (isSwitchingAccount || submitLockRef.current) return;
    setIsSwitchingAccount(true);
    try {
      const returnPath = searchString
        ? `/oauth/mcp/consent?${searchString}`
        : "/oauth/mcp/consent";
      await service.switchAccount(returnPath);
    } catch (error) {
      if (isNextRedirectError(error)) {
        throw error;
      }
      toast.error("Não foi possível trocar de conta. Tente novamente.");
      setIsSwitchingAccount(false);
    }
  }, [isSwitchingAccount, searchString, service]);

  const handleAuthorize = useCallback(async () => {
    if (submitLockRef.current || authorizedTeams.length === 0) return;
    submitLockRef.current = true;
    setIsSubmitting(true);

    try {
      const result = await service.submitAuthorization({
        oauth,
        allCurrentAndFutureTeams,
        authorizedTeams,
      });
      setSubmissionResult(result);
      if (result.mode === "redirected") {
        toast.success("Autorização concedida. Redirecionando para o cliente MCP...");
      } else {
        toast.success(
          allCurrentAndFutureTeams
            ? "Acesso preparado para todos os times atuais e futuros."
            : authorizedTeams.length === 1
              ? `Acesso preparado para o time ${authorizedTeams[0].teamName}.`
              : `Acesso preparado para ${authorizedTeams.length} times.`,
        );
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Não foi possível concluir a autorização.";
      toast.error(message);
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  }, [allCurrentAndFutureTeams, authorizedTeams, oauth, service]);

  const handleDeny = useCallback(async () => {
    if (submitLockRef.current || !account) return;
    submitLockRef.current = true;
    setIsSubmitting(true);

    try {
      toast.info("Solicitação recusada. Redirecionando...");
      const result = await service.denyAuthorization({
        oauth,
        supabaseId: account.supabaseId,
      });
      setSubmissionResult(result);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Não foi possível recusar a solicitação.";
      toast.error(message);
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  }, [account, oauth, service]);

  return {
    oauth,
    account,
    teams,
    accessibleTeams,
    filteredTeams,
    authorizations,
    authorizedTeams,
    allCurrentAndFutureTeams,
    writePermissions,
    readPermissions,
    searchQuery,
    setSearchQuery,
    isLoading: sessionResolving || isLoading,
    loadError,
    isSubmitting,
    isSwitchingAccount,
    submissionResult,
    canAuthorize:
      (allCurrentAndFutureTeams ? accessibleTeams.length > 0 : authorizedTeams.length > 0) &&
      !isSubmitting &&
      !isSwitchingAccount,
    handleToggleAllTeamsQuick,
    handleToggleTeam,
    handleSwitchAccount,
    handleAuthorize,
    handleDeny,
    handleResetDecision: useCallback(() => setSubmissionResult(null), []),
    handleRetryLoad: useCallback(() => {
      void loadBootstrap(true);
    }, [loadBootstrap]),
    ...configureDraft,
  };
}
