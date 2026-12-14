"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { toast } from "@/components/smoothui/toast";
import { toUserToastMessage } from "@/lib/ui/to-user-toast-message";
import { useTeamContext } from "@/app/context/TeamContext";
import { comissoesService } from "../services/ComissoesService";
import type { IComissoesService } from "../services/IComissoesService";
import {
  ALL_FILTER_VALUE,
  DEFAULT_COMMISSION_FILTERS,
  type CommissionEntry,
  type CommissionFilters,
  type CommissionFormTarget,
  type CommissionOverview,
  type CommissionPayload,
  type CreateCommissionPayload,
} from "./ComissoesTypes";

function normalize(value: string): string {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
}

export function matchesCommissionFilters(entry: CommissionEntry, filters: CommissionFilters): boolean {
  if (filters.search && !normalize(entry.clientName).includes(normalize(filters.search))) return false;
  if (filters.operadora !== ALL_FILTER_VALUE && entry.operadora !== filters.operadora) return false;
  if (filters.sdrId !== ALL_FILTER_VALUE && entry.sdr?.id !== filters.sdrId) return false;
  if (filters.closerId !== ALL_FILTER_VALUE && entry.closer?.id !== filters.closerId) return false;
  switch (filters.status) {
    case "open":
      return entry.summary.pending > 0;
    case "overdue":
      return entry.summary.overdueCount > 0;
    case "settled":
      return entry.summary.isSettled && !entry.isAdvanced;
    case "advanced":
      return entry.isAdvanced;
    default:
      return true;
  }
}

export function useComissoesHook(service: IComissoesService = comissoesService) {
  const params = useParams();
  const supabaseId = params.supabaseId as string;
  const { activeTeamId } = useTeamContext();

  const [year, setYear] = useState(() => new Date().getFullYear());
  const [overview, setOverview] = useState<CommissionOverview | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState<CommissionFilters>(DEFAULT_COMMISSION_FILTERS);
  const [formTarget, setFormTarget] = useState<CommissionFormTarget | null>(null);
  const [detailEntryId, setDetailEntryId] = useState<string | null>(null);
  const [isSalesListOpen, setIsSalesListOpen] = useState(false);
  const [isMutating, setIsMutating] = useState(false);
  const [busyInstallment, setBusyInstallment] = useState<string | null>(null);

  const inFlightKey = useRef<string | null>(null);
  const lastLoadedKey = useRef<string | null>(null);
  const latestRequestId = useRef(0);
  const mutationLock = useRef(false);

  const scope = useMemo(
    () => (supabaseId && activeTeamId ? { supabaseId, teamId: activeTeamId } : null),
    [supabaseId, activeTeamId],
  );

  const load = useCallback(
    async (force = false) => {
      if (!scope) return;
      const key = `${scope.supabaseId}|${scope.teamId}|${year}`;
      if (!force && (inFlightKey.current === key || lastLoadedKey.current === key)) return;

      // Outro time ou outro ano: não deixa os números anteriores na tela enquanto carrega.
      if (lastLoadedKey.current !== key) setOverview(null);
      const requestId = ++latestRequestId.current;
      inFlightKey.current = key;
      setIsLoading(true);
      setError(null);
      try {
        const result = await service.getOverview(scope, year);
        // Só a requisição mais recente vale: a de um time ou ano anterior que chega tarde é descartada.
        if (latestRequestId.current !== requestId) return;
        setOverview(result);
        lastLoadedKey.current = key;
      } catch (loadError) {
        if (latestRequestId.current === requestId) setError(toUserToastMessage(loadError));
      } finally {
        if (latestRequestId.current === requestId) {
          inFlightKey.current = null;
          setIsLoading(false);
        }
      }
    },
    [scope, service, year],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const refresh = useCallback(() => load(true), [load]);

  /** Trava no primeiro clique e libera no finally; recarrega para refazer os totais. */
  const runMutation = useCallback(
    async <T,>(action: () => Promise<T>, successMessage: string): Promise<T | null> => {
      if (!scope || mutationLock.current) return null;
      mutationLock.current = true;
      setIsMutating(true);
      try {
        const result = await action();
        toast.success(successMessage);
        await load(true);
        return result;
      } catch (mutationError) {
        toast.error(toUserToastMessage(mutationError));
        return null;
      } finally {
        mutationLock.current = false;
        setIsMutating(false);
      }
    },
    [load, scope],
  );

  const createEntry = useCallback(
    (payload: CreateCommissionPayload) =>
      runMutation(() => service.create(scope!, payload), "Comissão lançada."),
    [runMutation, scope, service],
  );

  const updateEntry = useCallback(
    (entryId: string, payload: CommissionPayload) =>
      runMutation(() => service.update(scope!, entryId, payload), "Comissão atualizada."),
    [runMutation, scope, service],
  );

  const removeEntry = useCallback(
    async (entryId: string) => {
      const removed = await runMutation(async () => {
        await service.remove(scope!, entryId);
        return true;
      }, "Comissão excluída.");
      if (removed) setDetailEntryId(null);
      return removed === true;
    },
    [runMutation, scope, service],
  );

  const toggleInstallment = useCallback(
    async (entryId: string, installmentNumber: number, received: boolean) => {
      setBusyInstallment(`${entryId}:${installmentNumber}`);
      try {
        await runMutation(
          () => service.setInstallmentReceived(scope!, entryId, installmentNumber, received),
          received ? "Parcela marcada como recebida." : "Parcela voltou para pendente.",
        );
      } finally {
        setBusyInstallment(null);
      }
    },
    [runMutation, scope, service],
  );

  const entries = useMemo(() => overview?.entries ?? [], [overview]);
  const filteredEntries = useMemo(
    () => entries.filter((entry) => matchesCommissionFilters(entry, filters)),
    [entries, filters],
  );
  const operadoras = useMemo(
    () => [...new Set(entries.map((entry) => entry.operadora))].sort((a, b) => a.localeCompare(b, "pt-BR")),
    [entries],
  );
  const detailEntry = useMemo(
    () => entries.find((entry) => entry.id === detailEntryId) ?? null,
    [entries, detailEntryId],
  );

  const setFilter = useCallback(<K extends keyof CommissionFilters>(key: K, value: CommissionFilters[K]) => {
    setFilters((current) => ({ ...current, [key]: value }));
  }, []);
  const clearFilters = useCallback(() => setFilters(DEFAULT_COMMISSION_FILTERS), []);
  const hasActiveFilters = useMemo(
    () => JSON.stringify(filters) !== JSON.stringify(DEFAULT_COMMISSION_FILTERS),
    [filters],
  );

  return {
    year,
    setYear,
    overview,
    isLoading,
    error,
    refresh,
    filters,
    setFilter,
    clearFilters,
    hasActiveFilters,
    filteredEntries,
    operadoras,
    formTarget,
    setFormTarget,
    detailEntry,
    setDetailEntryId,
    isSalesListOpen,
    setIsSalesListOpen,
    isMutating,
    busyInstallment,
    createEntry,
    updateEntry,
    removeEntry,
    toggleInstallment,
  };
}

export type ComissoesContextValue = ReturnType<typeof useComissoesHook>;
