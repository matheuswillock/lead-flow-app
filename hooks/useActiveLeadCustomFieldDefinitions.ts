"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { LeadCustomFieldDefinitionDTO } from "@/lib/leadCustomFields/types";
import { API_CLIENT_BASE } from "@/lib/route-map";
import { getOrFetchClientCache, readClientCache } from "@/lib/cache/clientResponseCache";

const CUSTOM_FIELDS_TTL_MS = 2 * 60 * 1000;

/**
 * Busca as definições ativas de custom fields do time, com dedupe global e cache
 * por (supabaseId, teamId).
 */
export function useActiveLeadCustomFieldDefinitions(supabaseId?: string, teamId?: string | null) {
  const [definitions, setDefinitions] = useState<LeadCustomFieldDefinitionDTO[]>(() => {
    if (!supabaseId || !teamId) return [];
    return readClientCache<LeadCustomFieldDefinitionDTO[]>(
      `lead-custom-fields:${supabaseId}:${teamId}`,
      CUSTOM_FIELDS_TTL_MS,
    ) ?? [];
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const latestRequestKeyRef = useRef<string | null>(null);
  const lastSettledKeyRef = useRef<string | null>(null);
  const inFlightKeyRef = useRef<string | null>(null);

  const loadDefinitions = useCallback(
    async (options?: { force?: boolean }) => {
      if (!supabaseId || !teamId) {
        setDefinitions([]);
        setError(null);
        latestRequestKeyRef.current = null;
        lastSettledKeyRef.current = null;
        inFlightKeyRef.current = null;
        return;
      }

      const requestKey = `${supabaseId}:${teamId}`;
      const cacheKey = `lead-custom-fields:${requestKey}`;
      latestRequestKeyRef.current = requestKey;

      if (
        !options?.force &&
        (inFlightKeyRef.current === requestKey || lastSettledKeyRef.current === requestKey)
      ) {
        return;
      }

      const cached = !options?.force
        ? readClientCache<LeadCustomFieldDefinitionDTO[]>(cacheKey, CUSTOM_FIELDS_TTL_MS)
        : null;
      if (cached) {
        setDefinitions(cached);
        lastSettledKeyRef.current = requestKey;
        return;
      }

      inFlightKeyRef.current = requestKey;
      setLoading(true);
      setError(null);
      try {
        const activeDefinitions = await getOrFetchClientCache<LeadCustomFieldDefinitionDTO[]>(
          cacheKey,
          async () => {
            const response = await fetch(`${API_CLIENT_BASE}/teams/${teamId}/lead-custom-fields`, {
              headers: { "x-supabase-user-id": supabaseId, "x-team-id": teamId },
            });
            const json = await response.json();
            if (!response.ok || !json?.isValid) {
              throw new Error(json?.errorMessages?.[0] ?? "Erro ao carregar campos personalizados");
            }
            return (json.result as LeadCustomFieldDefinitionDTO[]).filter((def) => def.isActive);
          },
          { ttlMs: CUSTOM_FIELDS_TTL_MS, force: options?.force },
        );
        if (latestRequestKeyRef.current !== requestKey) {
          return;
        }
        setDefinitions(activeDefinitions);
        lastSettledKeyRef.current = requestKey;
      } catch (loadError) {
        if (latestRequestKeyRef.current !== requestKey) {
          return;
        }
        // Assenta a chave mesmo em erro para evitar retry storm em 5xx.
        lastSettledKeyRef.current = requestKey;
        setError(
          loadError instanceof Error ? loadError.message : "Erro ao carregar campos personalizados"
        );
      } finally {
        if (inFlightKeyRef.current === requestKey) {
          inFlightKeyRef.current = null;
        }
        if (latestRequestKeyRef.current === requestKey) {
          setLoading(false);
        }
      }
    },
    [supabaseId, teamId]
  );

  useEffect(() => {
    void loadDefinitions();
  }, [loadDefinitions]);

  const refreshDefinitions = useCallback(() => {
    lastSettledKeyRef.current = null;
    return loadDefinitions({ force: true });
  }, [loadDefinitions]);

  return { definitions, loading, error, refreshDefinitions };
}
