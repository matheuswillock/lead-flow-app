import { API_CLIENT_BASE } from "@/lib/route-map";
import { integrationsService } from "@/app/[supabaseId]/integrations/features/services/IntegrationsService";
import type { LeadFormQuoteSettings } from "../context/LeadFormPageTypes";
import type { ILeadFormPageService } from "./ILeadFormPageService";

type OutputResponse = { isValid: boolean; errorMessages?: string[]; result?: LeadFormQuoteSettings };

/**
 * Copiar a URL delega para o `integrationsService` compartilhado (mesmo
 * boundary que `IntegrationsContext` já usa); a configuração da aba Cotação
 * fala direto com `/teams/{teamId}/lead-form-settings`.
 */
class LeadFormPageService implements ILeadFormPageService {
  copyToClipboard(value: string): Promise<boolean> {
    return integrationsService.copyToClipboard(value);
  }

  getQuoteSettings(input: { supabaseId: string; teamId: string }): Promise<LeadFormQuoteSettings> {
    return this.request(input, "GET");
  }

  updateQuoteSettings(input: { supabaseId: string; teamId: string; quoteEnabled: boolean }): Promise<LeadFormQuoteSettings> {
    return this.request(input, "PUT", { quoteEnabled: input.quoteEnabled });
  }

  private async request(
    input: { supabaseId: string; teamId: string },
    method: "GET" | "PUT",
    body?: { quoteEnabled: boolean },
  ): Promise<LeadFormQuoteSettings> {
    const response = await fetch(`${API_CLIENT_BASE}/teams/${encodeURIComponent(input.teamId)}/lead-form-settings`, {
      method,
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        "x-supabase-user-id": input.supabaseId,
        "x-team-id": input.teamId,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const output = (await response.json().catch(() => null)) as OutputResponse | null;
    if (!response.ok || !output?.isValid || !output.result) {
      throw new Error(output?.errorMessages?.[0] ?? "Não foi possível carregar a configuração do formulário.");
    }
    return output.result;
  }
}

export const leadFormPageService = new LeadFormPageService();
