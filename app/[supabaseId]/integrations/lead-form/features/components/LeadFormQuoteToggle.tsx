"use client";

import { Button } from "@/components/reui/button";
import { Switch } from "@/components/reui/switch";
import { Label } from "@/components/reui/label";
import { Skeleton } from "@/components/reui/skeleton";
import type { LeadFormQuoteSettingsActions, LeadFormQuoteSettingsState } from "../context/LeadFormPageTypes";

const SWITCH_ID = "lead-form-quote-toggle";

/** Toggle "Cotação" ao lado dos botões do link. Some quando o time não tem o simulador. */
export function LeadFormQuoteToggle({
  settings,
  isLoading,
  isSaving,
  setQuoteEnabled,
}: Pick<LeadFormQuoteSettingsState, "settings" | "isLoading" | "isSaving"> &
  Pick<LeadFormQuoteSettingsActions, "setQuoteEnabled">) {
  if (isLoading && !settings) {
    return <Skeleton className="h-11 w-32 rounded-full" aria-label="Carregando a configuração da cotação" />;
  }
  if (!settings?.simulatorAvailable) return null;

  return (
    <div className="flex min-h-11 items-center gap-2 rounded-full border px-4">
      <Label htmlFor={SWITCH_ID} className="cursor-pointer text-sm font-medium">
        Cotação
      </Label>
      <Switch
        id={SWITCH_ID}
        checked={settings.quoteEnabled}
        disabled={!settings.canEdit || isSaving}
        // Área de toque de 44px no celular, mesmo padrão do toggle Pipeline ↔ Kanban do CRM.
        className="max-lg:h-11 max-lg:w-[52px] max-lg:border-x-8 max-lg:border-y-[12px] max-lg:bg-clip-padding"
        onCheckedChange={(checked) => void setQuoteEnabled(checked)}
        aria-describedby={`${SWITCH_ID}-help`}
      />
    </div>
  );
}

/** Frase abaixo da linha do link: o efeito do toggle, por que ele está travado ou a falha ao carregar. */
export function LeadFormQuoteToggleHelp({
  settings,
  loadError,
  retry,
}: Pick<LeadFormQuoteSettingsState, "settings" | "loadError"> & Pick<LeadFormQuoteSettingsActions, "retry">) {
  if (loadError && !settings) {
    return (
      <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground" role="alert">
        {loadError}
        <Button variant="link" size="sm" className="h-auto min-h-11 px-0 text-xs max-lg:min-h-11" onClick={retry}>
          Tentar de novo
        </Button>
      </p>
    );
  }
  if (!settings?.simulatorAvailable) return null;
  return (
    <p id={`${SWITCH_ID}-help`} className="text-xs text-muted-foreground">
      {settings.canEdit
        ? "Com a cotação ligada, o formulário ganha a aba Cotação com o simulador de planos."
        : "Com a cotação ligada, o formulário ganha a aba Cotação com o simulador de planos. Só o gerente ou o master podem alterar."}
    </p>
  );
}
