"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "@/components/smoothui/toast";
import { toastUserError } from "@/lib/ui/to-user-toast-message";
import { useTeamContext } from "@/app/context/TeamContext";
import { leadFormPageService } from "../services/LeadFormPageService";
import type {
  LeadFormQuoteSettings,
  LeadFormQuoteSettingsActions,
  LeadFormQuoteSettingsState,
} from "./LeadFormPageTypes";

/**
 * Estado do toggle "Cotação" do formulário de captação. Leitura idempotente por
 * `supabaseId:teamId`, com guarda de requisição em andamento e de último sucesso;
 * a alteração trava no primeiro clique e libera no `finally`.
 */
export function useLeadFormQuoteSettings(supabaseId: string): LeadFormQuoteSettingsState & LeadFormQuoteSettingsActions {
  const { activeTeamId } = useTeamContext();
  const [settings, setSettings] = useState<LeadFormQuoteSettings | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);
  const inFlightKeyRef = useRef<string | null>(null);
  const loadedKeyRef = useRef<string | null>(null);
  const savingRef = useRef(false);

  useEffect(() => {
    if (!activeTeamId) return;
    const key = `${supabaseId}:${activeTeamId}:${reloadToken}`;
    if (inFlightKeyRef.current === key || loadedKeyRef.current === key) return;
    inFlightKeyRef.current = key;
    setIsLoading(true);
    setLoadError(null);
    leadFormPageService
      .getQuoteSettings({ supabaseId, teamId: activeTeamId })
      .then((result) => {
        if (inFlightKeyRef.current !== key) return;
        loadedKeyRef.current = key;
        setSettings(result);
      })
      .catch(() => {
        if (inFlightKeyRef.current === key) setLoadError("Não foi possível carregar a configuração da cotação.");
      })
      .finally(() => {
        if (inFlightKeyRef.current === key) {
          inFlightKeyRef.current = null;
          setIsLoading(false);
        }
      });
  }, [supabaseId, activeTeamId, reloadToken]);

  const setQuoteEnabled = useCallback(
    async (enabled: boolean) => {
      if (!activeTeamId || savingRef.current || !settings?.canEdit) return;
      savingRef.current = true;
      setIsSaving(true);
      const previous = settings;
      setSettings({ ...settings, quoteEnabled: enabled });
      try {
        const result = await leadFormPageService.updateQuoteSettings({ supabaseId, teamId: activeTeamId, quoteEnabled: enabled });
        setSettings(result);
        toast.success(enabled ? "Cotação ligada no formulário." : "Cotação desligada no formulário.");
      } catch (error) {
        setSettings(previous);
        toastUserError(error instanceof Error ? error : new Error("Não foi possível alterar a cotação do formulário."));
      } finally {
        savingRef.current = false;
        setIsSaving(false);
      }
    },
    [activeTeamId, settings, supabaseId],
  );

  const retry = useCallback(() => setReloadToken((token) => token + 1), []);

  return { settings, isLoading, isSaving, loadError, setQuoteEnabled, retry };
}
