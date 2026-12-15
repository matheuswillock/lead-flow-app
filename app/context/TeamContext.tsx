"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Output } from "@/lib/output";
import { toast } from "@/components/smoothui/toast";
import { toastUserError } from "@/lib/ui/to-user-toast-message";
import type { AccountAccessDecision } from "@/app/api/shared/accountAccessDecision/types";
import { resolveActiveTeamId } from "@/lib/account/teamAccessDecision";
import {
  readTeamsBootstrapCache,
  writeTeamsBootstrapCache,
} from "@/lib/bootstrap/sessionBootstrapCache";
import { API_CLIENT_BASE } from "@/lib/route-map";

const teamsInFlightBySupabaseId = new Map<string, Promise<Output>>();

export interface TeamSummary {
  id: string;
  name: string;
  masterId: string;
  accountMasterId?: string;
  accountName?: string;
  isOwnAccount?: boolean;
  isAssociateAccount?: boolean;
  sponsorMasterId?: string | null;
  associateAccountName?: string | null;
  isAccessible?: boolean;
  accountSubscriptionActive?: boolean;
  accountMasterBanned?: boolean;
  accountAccessDecision?: AccountAccessDecision;
  isDefault: boolean;
  role: "manager" | "backoffice" | "operator";
  functions: ("SDR" | "CLOSER")[];
  canCreateAccountUsers: boolean;
  canManageAccountTeams: boolean;
  canTransferAccountLeads: boolean;
  canViewAllTeams: boolean;
  accountTeamsCount?: number;
  hasTransferRoutes?: boolean;
  membershipCreatedAt: string;
  isPending?: boolean;
  pendingPayment?: {
    id: string;
    paymentId: string;
    paymentStatus: string;
    paymentMethod: string;
    checkoutUrl: string;
  } | null;
  /** Time de cliente em que a equipe Corretor Studio entrou como suporte (sem ser membro). */
  isSupportAccess?: boolean;
}

interface TeamContextState {
  teams: TeamSummary[];
  activeTeamId: string | null;
  activeTeam: TeamSummary | null;
  activeRole: "manager" | "backoffice" | "operator" | null;
  activeFunctions: ("SDR" | "CLOSER")[];
  isTeamMaster: boolean;
  isLoading: boolean;
  error: string | null;
  isSwitchingTeam: boolean;
  switchingTeamName: string | null;
  isTeamSwitchPersisted: boolean;
  accountAccessDecision: AccountAccessDecision | null;
  /** Manager do backoffice: o seletor mostra a busca de contas de clientes. */
  canSupportSearch: boolean;
  /** A equipe de suporte está numa conta de cliente: não paga nem exporta dados dela. */
  isSupportAccess: boolean;
  refreshTeams: () => Promise<void>;
  setProfileId: (profileId: string | null) => void;
  setActiveTeamId: (teamId: string) => Promise<void>;
  /** Entra num time de cliente como suporte e recarrega o app já nesse time. */
  enterSupportTeam: (teamId: string) => Promise<void>;
  completeTeamSwitch: () => void;
}

const TeamContext = createContext<TeamContextState | undefined>(undefined);

// Referência estável — evita recriar consumers (ex.: loadLeads do CRM) a cada render
// quando o time ainda não tem functions.
const EMPTY_TEAM_FUNCTIONS: ("SDR" | "CLOSER")[] = [];

function getStorageKey(supabaseId: string) {
  return `activeTeamId:${supabaseId}`;
}

function isTeamAvailable(team: TeamSummary) {
  return !team.isPending;
}

interface TeamProviderProps {
  children: React.ReactNode;
  supabaseId: string;
  profileId?: string | null;
  /** Dados resolvidos no servidor (layout) — evita o fetch inicial no cliente. */
  initialTeams?: TeamSummary[] | null;
  initialActiveTeamId?: string | null;
  initialAccountAccessDecision?: AccountAccessDecision | null;
  initialCanSupportSearch?: boolean;
}

export const TeamProvider = ({
  children,
  supabaseId,
  profileId = null,
  initialTeams = null,
  initialActiveTeamId = null,
  initialAccountAccessDecision = null,
  initialCanSupportSearch = false,
}: TeamProviderProps) => {
  const storageKey = getStorageKey(supabaseId);
  const hasInitialTeams = initialTeams !== null;
  const initialDecision =
    initialAccountAccessDecision ??
    initialTeams?.find((team) => team.id === initialActiveTeamId)?.accountAccessDecision ??
    null;

  const [teams, setTeams] = useState<TeamSummary[]>(initialTeams ?? []);
  const [activeTeamId, setActiveTeamIdState] = useState<string | null>(initialActiveTeamId);
  const [isLoading, setIsLoading] = useState(!hasInitialTeams);
  const [error, setError] = useState<string | null>(null);
  const [isSwitchingTeam, setIsSwitchingTeam] = useState(false);
  const [switchingTeamName, setSwitchingTeamName] = useState<string | null>(null);
  const [isTeamSwitchPersisted, setIsTeamSwitchPersisted] = useState(false);
  const [accountAccessDecision, setAccountAccessDecision] = useState<AccountAccessDecision | null>(initialDecision);
  const [canSupportSearch, setCanSupportSearch] = useState(initialCanSupportSearch);
  const [resolvedProfileId, setResolvedProfileId] = useState<string | null>(profileId);
  const serverActiveTeamIdRef = useRef<string | null>(initialActiveTeamId);
  const activeTeamIdRef = useRef<string | null>(initialActiveTeamId);
  const pendingActiveTeamSwitchRef = useRef<string | null>(null);
  const teamSwitchGenerationRef = useRef(0);
  const teamsRef = useRef<TeamSummary[]>(initialTeams ?? []);
  const initializedRef = useRef(false);
  const serverTeamsReadyRef = useRef(hasInitialTeams);
  const bootstrapHydratedRef = useRef(hasInitialTeams);
  const initialFetchSkippedRef = useRef(false);

  useEffect(() => {
    setResolvedProfileId(profileId ?? null);
  }, [profileId]);

  useEffect(() => {
    activeTeamIdRef.current = activeTeamId;
  }, [activeTeamId]);

  useEffect(() => {
    teamsRef.current = teams;
  }, [teams]);

  useEffect(() => {
    if (bootstrapHydratedRef.current) return;
    bootstrapHydratedRef.current = true;

    const cached = readTeamsBootstrapCache(supabaseId);
    if (cached) {
      setTeams(cached.teams as TeamSummary[]);
      serverActiveTeamIdRef.current = cached.activeTeamId ?? null;
      setAccountAccessDecision(
        (cached.teams as TeamSummary[]).find((team) => team.id === cached.activeTeamId)?.accountAccessDecision ?? null
      );
      if (cached.activeTeamId) {
        setActiveTeamIdState(cached.activeTeamId);
      }
      setIsLoading(false);
      return;
    }

    if (typeof window !== "undefined") {
      const stored = window.localStorage.getItem(storageKey);
      if (stored) {
        setActiveTeamIdState(stored);
      }
    }
  }, [storageKey, supabaseId]);

  const refreshTeams = useCallback(async () => {
    if (!supabaseId) {
      return;
    }

    const cachedTeams = readTeamsBootstrapCache(supabaseId);
    const shouldBlockUi = !cachedTeams;

    try {
      if (shouldBlockUi) {
        setIsLoading(true);
      }
      setError(null);

      const createTeamsRequest = async (): Promise<Output> => {
        const response = await fetch(`${API_CLIENT_BASE}/teams`, {
          headers: {
            "x-supabase-user-id": supabaseId
          }
        });

        const output: Output = await response.json();
        return output;
      };

      const existingRequest = teamsInFlightBySupabaseId.get(supabaseId);
      const requestPromise = existingRequest
        ?? createTeamsRequest().finally(() => {
          teamsInFlightBySupabaseId.delete(supabaseId);
        });

      if (!existingRequest) {
        teamsInFlightBySupabaseId.set(supabaseId, requestPromise);
      }

      const output = await requestPromise;

      if (!output.isValid) {
        setError(output.errorMessages?.join(", ") || "Failed to load teams");
        return;
      }

      const payload = output.result as {
        teams: TeamSummary[];
        activeTeamId: string | null;
        canSupportSearch?: boolean;
      };
      serverTeamsReadyRef.current = true;
      setCanSupportSearch(payload.canSupportSearch === true);
      setTeams(payload.teams || []);
      serverActiveTeamIdRef.current = payload.activeTeamId ?? null;
      if (!pendingActiveTeamSwitchRef.current) {
        setAccountAccessDecision(
          payload.teams.find((team) => team.id === payload.activeTeamId)?.accountAccessDecision ?? null
        );
      }

      const resolvedActiveTeamId = payload.activeTeamId ?? activeTeamIdRef.current ?? null;

      writeTeamsBootstrapCache(supabaseId, {
        teams: payload.teams || [],
        activeTeamId: resolvedActiveTeamId,
      });

      if (payload.activeTeamId && !pendingActiveTeamSwitchRef.current) {
        const serverTeam = payload.teams.find((team) => team.id === payload.activeTeamId);
        if (serverTeam && isTeamAvailable(serverTeam) && payload.activeTeamId !== activeTeamIdRef.current) {
          activeTeamIdRef.current = payload.activeTeamId;
          setActiveTeamIdState(payload.activeTeamId);
          if (typeof window !== "undefined") {
            window.localStorage.setItem(storageKey, payload.activeTeamId);
          }
        }
      }
    } catch (err) {
      console.error("Error fetching teams:", err);
      setError("Network error while fetching teams");
    } finally {
      setIsLoading(false);
    }
  }, [storageKey, supabaseId]);

  const persistActiveTeam = useCallback(async (
    teamId: string,
    generation?: number,
  ): Promise<AccountAccessDecision | null> => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(storageKey, teamId);
    }

    if (serverActiveTeamIdRef.current === teamId) {
      return teamsRef.current.find((team) => team.id === teamId)?.accountAccessDecision ?? null;
    }

    try {
      const response = await fetch(`${API_CLIENT_BASE}/teams/active`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-supabase-user-id": supabaseId
        },
        body: JSON.stringify({ teamId })
      });
      const output = await response.json();
      if (!response.ok || !output.isValid) {
        throw new Error(output.errorMessages?.join(", ") || "Não foi possível alterar o time ativo.");
      }
      if (generation !== undefined && generation !== teamSwitchGenerationRef.current) {
        return output.result?.accountAccessDecision ?? null;
      }

      serverActiveTeamIdRef.current = teamId;

      writeTeamsBootstrapCache(supabaseId, {
        teams: teamsRef.current,
        activeTeamId: teamId,
      });

      return output.result?.accountAccessDecision ?? null;
    } catch (err) {
      console.error("Error updating active team:", err);
      throw err;
    }
  }, [storageKey, supabaseId]);

  const completeTeamSwitch = useCallback(() => {
    pendingActiveTeamSwitchRef.current = null;
    setIsSwitchingTeam(false);
    setSwitchingTeamName(null);
    setIsTeamSwitchPersisted(false);
  }, []);

  const setProfileId = useCallback((nextProfileId: string | null) => {
    setResolvedProfileId(nextProfileId);
  }, []);

  const revertTeamSwitch = useCallback((previousTeamId: string | null) => {
    pendingActiveTeamSwitchRef.current = null;
    activeTeamIdRef.current = previousTeamId;
    setActiveTeamIdState(previousTeamId);
    setIsSwitchingTeam(false);
    setSwitchingTeamName(null);
    setIsTeamSwitchPersisted(false);
    setAccountAccessDecision(
      teamsRef.current.find((team) => team.id === previousTeamId)?.accountAccessDecision ?? null
    );

    if (typeof window === "undefined") {
      return;
    }

    if (previousTeamId) {
      window.localStorage.setItem(storageKey, previousTeamId);
      return;
    }

    window.localStorage.removeItem(storageKey);
  }, [storageKey]);

  const setActiveTeamId = useCallback(async (teamId: string) => {
    const targetTeam = teams.find((team) => team.id === teamId);
    if (!teamId || teamId === activeTeamId || !targetTeam) {
      return;
    }

    if (!isTeamAvailable(targetTeam)) {
      return;
    }

    const previousTeamId = activeTeamIdRef.current;
    const generation = ++teamSwitchGenerationRef.current;
    pendingActiveTeamSwitchRef.current = teamId;

    setIsTeamSwitchPersisted(false);
    setIsSwitchingTeam(true);
    setSwitchingTeamName(targetTeam.name);
    setAccountAccessDecision(targetTeam.accountAccessDecision ?? {
      state: "restricted",
      reason: "subscription_unavailable",
    });
    activeTeamIdRef.current = teamId;
    setActiveTeamIdState(teamId);

    try {
      const nextDecision = await persistActiveTeam(teamId, generation);
      if (generation !== teamSwitchGenerationRef.current) {
        return;
      }
      if (nextDecision) {
        setAccountAccessDecision(nextDecision);
      }
      setIsTeamSwitchPersisted(true);
    } catch (error) {
      toastUserError(error);
      if (generation !== teamSwitchGenerationRef.current) {
        return;
      }
      revertTeamSwitch(previousTeamId);
    }
  }, [activeTeamId, persistActiveTeam, revertTeamSwitch, teams]);

  const enterSupportTeam = useCallback(async (teamId: string) => {
    try {
      const response = await fetch(`${API_CLIENT_BASE}/teams/active`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-supabase-user-id": supabaseId,
        },
        body: JSON.stringify({ teamId }),
      });
      const output = await response.json();
      if (!response.ok || !output.isValid) {
        throw new Error(output.errorMessages?.join(", ") || "Não foi possível entrar nesta conta.");
      }

      if (typeof window !== "undefined") {
        window.localStorage.setItem(storageKey, teamId);
        // O servidor já guardou o time ativo: recarrega para o app inteiro nascer nele.
        window.location.reload();
      }
    } catch (err) {
      console.error("Error entering support team:", err);
      toastUserError(err);
    }
  }, [storageKey, supabaseId]);

  useEffect(() => {
    if (!supabaseId) return;
    // Com bootstrap server-side, a primeira execução não precisa refazer o fetch.
    if (hasInitialTeams && !initialFetchSkippedRef.current) {
      initialFetchSkippedRef.current = true;
      return;
    }
    void refreshTeams();
  }, [supabaseId, refreshTeams, hasInitialTeams]);

  useEffect(() => {
    if (initializedRef.current) return;
    if (!serverTeamsReadyRef.current) return;
    if (teams.length === 0) return;

    let nextTeamId: string | null = null;

    if (serverActiveTeamIdRef.current) {
      const serverTeam = teams.find((team) => team.id === serverActiveTeamIdRef.current);
      if (serverTeam && isTeamAvailable(serverTeam)) {
        nextTeamId = serverActiveTeamIdRef.current;
      }
    }

    if (!nextTeamId && typeof window !== "undefined") {
      const stored = window.localStorage.getItem(storageKey);
      const storedTeam = stored ? teams.find((team) => team.id === stored) : null;
      if (stored && storedTeam && isTeamAvailable(storedTeam)) {
        nextTeamId = stored;
      }
    }

    if (!nextTeamId) {
      nextTeamId = resolveActiveTeamId({
        currentTeamId: serverActiveTeamIdRef.current,
        teams,
      });
    }

    if (nextTeamId) {
      initializedRef.current = true;
      activeTeamIdRef.current = nextTeamId;
      setActiveTeamIdState(nextTeamId);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(storageKey, nextTeamId);
      }

      if (nextTeamId !== serverActiveTeamIdRef.current) {
        persistActiveTeam(nextTeamId).catch((err) => {
          console.error("Error persisting initial team:", err);
        });
      }
    }
  }, [storageKey, teams, persistActiveTeam]);

  useEffect(() => {
    if (!activeTeamId) return;
    if (!teams.some((team) => team.id === activeTeamId)) {
      const fallback = resolveActiveTeamId({ currentTeamId: null, teams });
      if (fallback) {
        setActiveTeamIdState(fallback);
        setAccountAccessDecision(
          teams.find((team) => team.id === fallback)?.accountAccessDecision ?? null
        );
        persistActiveTeam(fallback).catch((err) => {
          console.error("Error persisting fallback team:", err);
        });
      }
    }
  }, [activeTeamId, teams, persistActiveTeam]);

  const activeTeam = useMemo(() => {
    return teams.find((team) => team.id === activeTeamId) || null;
  }, [teams, activeTeamId]);

  const activeRole = activeTeam?.role ?? null;
  const activeFunctions = activeTeam?.functions ?? EMPTY_TEAM_FUNCTIONS;
  const isTeamMaster = !!(
    resolvedProfileId &&
    activeTeam &&
    activeTeam.masterId === resolvedProfileId
  );

  useEffect(() => {
    if (!activeTeam?.isSupportAccess || typeof window === "undefined") return;
    // Avisa uma vez por conta e sessão que o acesso é como suporte.
    const noticeKey = `support-notice:${activeTeam.id}`;
    try {
      if (window.sessionStorage.getItem(noticeKey)) return;
      window.sessionStorage.setItem(noticeKey, "1");
    } catch {
      // Sem sessionStorage o aviso pode repetir, o que é aceitável.
    }
    toast.info(`Você está acessando a conta de ${activeTeam.accountName ?? "cliente"} como suporte.`);
  }, [activeTeam]);

  useEffect(() => {
    if (!activeTeamId || !activeTeam) return;
    if (activeRole === "operator" && activeFunctions.length === 0) {
      toast.info("Seu time atual não possui funções atribuídas.");
    }
  }, [activeTeamId, activeTeam, activeRole, activeFunctions]);

  const value = useMemo<TeamContextState>(() => ({
    teams,
    activeTeamId,
    activeTeam,
    activeRole,
    activeFunctions,
    isTeamMaster,
    isLoading,
    error,
    isSwitchingTeam,
    switchingTeamName,
    isTeamSwitchPersisted,
    accountAccessDecision,
    canSupportSearch,
    isSupportAccess: activeTeam?.isSupportAccess === true,
    refreshTeams,
    setProfileId,
    setActiveTeamId,
    enterSupportTeam,
    completeTeamSwitch,
  }), [
    teams,
    activeTeamId,
    activeTeam,
    activeRole,
    activeFunctions,
    isTeamMaster,
    isLoading,
    error,
    isSwitchingTeam,
    switchingTeamName,
    isTeamSwitchPersisted,
    accountAccessDecision,
    canSupportSearch,
    refreshTeams,
    setProfileId,
    setActiveTeamId,
    enterSupportTeam,
    completeTeamSwitch,
  ]);

  return (
    <TeamContext.Provider value={value}>
      {children}
    </TeamContext.Provider>
  );
};

export const useTeamContext = () => {
  const context = useContext(TeamContext);
  if (!context) {
    throw new Error("useTeamContext must be used within a TeamProvider");
  }
  return context;
};

export const useOptionalTeamContext = () => useContext(TeamContext);
