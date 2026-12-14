"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { API_CLIENT_BASE } from "@/lib/route-map";
import { getOrFetchClientCache, readClientCache } from "@/lib/cache/clientResponseCache";

export type HealthPlanOption = {
  id: string;
  name: string;
  iconUrl?: string | null;
  isDefault?: boolean;
};

const HEALTH_PLANS_TTL_MS = 10 * 60 * 1000;

export function useHealthPlans(supabaseId?: string, teamId?: string | null) {
  const [healthPlans, setHealthPlans] = useState<HealthPlanOption[]>(() => {
    if (!supabaseId) return [];
    return (
      readClientCache<HealthPlanOption[]>(
        `health-plans:${supabaseId}:${teamId ?? ""}`,
        HEALTH_PLANS_TTL_MS
      ) ?? []
    );
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lastSuccessKeyRef = useRef<string | null>(null);

  const loadHealthPlans = useCallback(
    async (options?: { force?: boolean }) => {
      if (!supabaseId) {
        setHealthPlans([]);
        setError(null);
        return;
      }

      const requestKey = `${supabaseId}:${teamId ?? ""}`;
      const cacheKey = `health-plans:${requestKey}`;
      if (!options?.force && lastSuccessKeyRef.current === requestKey) {
        return;
      }

      const cached = !options?.force
        ? readClientCache<HealthPlanOption[]>(cacheKey, HEALTH_PLANS_TTL_MS)
        : null;
      if (cached) {
        setHealthPlans(cached);
        lastSuccessKeyRef.current = requestKey;
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const plans = await getOrFetchClientCache<HealthPlanOption[]>(
          cacheKey,
          async () => {
            const response = await fetch(`${API_CLIENT_BASE}/health-plans`, {
              method: "GET",
              headers: {
                "x-supabase-user-id": supabaseId,
                ...(teamId ? { "x-team-id": teamId } : {}),
              },
            });

            const result = await response.json().catch(() => null);
            if (!response.ok || !result?.isValid) {
              const errorMessage =
                result?.errorMessages?.join(", ") || "Erro ao carregar planos de saúde";
              throw new Error(errorMessage);
            }

            return (result.result?.healthPlans || []) as HealthPlanOption[];
          },
          { ttlMs: HEALTH_PLANS_TTL_MS, force: options?.force }
        );
        setHealthPlans(plans);
        lastSuccessKeyRef.current = requestKey;
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : "Erro ao carregar planos de saúde");
      } finally {
        setLoading(false);
      }
    },
    [supabaseId, teamId]
  );

  useEffect(() => {
    void loadHealthPlans();
  }, [loadHealthPlans]);

  return {
    healthPlans,
    loading,
    error,
    refreshHealthPlans: () => loadHealthPlans({ force: true }),
  };
}
