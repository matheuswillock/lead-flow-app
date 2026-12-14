import { API_CLIENT_BASE } from "@/lib/route-map";
import type { IPublicQuoteService, QuoteDiagnosisResult } from "./IPublicQuoteService";
import type { QuoteHospital } from "../context/quoteSteps";

type OutputResponse<T> = { isValid: boolean; errorMessages?: string[]; successMessages?: string[]; result?: T };

async function readOutput<T>(response: Response, fallback: string): Promise<T> {
  const output = (await response.json().catch(() => null)) as OutputResponse<T> | null;
  if (!response.ok || !output?.isValid || output.result === undefined) {
    throw new Error(output?.errorMessages?.[0] ?? fallback);
  }
  return output.result;
}

function tracking() {
  if (typeof window === "undefined") return {};
  const url = new URL(window.location.href);
  const value = (key: string) => url.searchParams.get(key)?.trim() || undefined;
  return {
    utmSource: value("utm_source"),
    utmMedium: value("utm_medium"),
    utmCampaign: value("utm_campaign"),
    landingUrl: window.location.href,
    referrer: document.referrer || undefined,
  };
}

class PublicQuoteService implements IPublicQuoteService {
  async searchHospitals(input: { teamId: string; supabaseId?: string; uf: string; query: string }): Promise<QuoteHospital[]> {
    const params = new URLSearchParams({ teamId: input.teamId, uf: input.uf, q: input.query });
    if (input.supabaseId) params.set("supabaseId", input.supabaseId);
    const response = await fetch(`${API_CLIENT_BASE}/integrations/lead-form/quote/hospitals?${params}`);
    return readOutput<QuoteHospital[]>(response, "Não foi possível buscar hospitais agora.");
  }

  async simulate(input: Parameters<IPublicQuoteService["simulate"]>[0]): Promise<QuoteDiagnosisResult> {
    const response = await fetch(`${API_CLIENT_BASE}/integrations/lead-form/quote/simulate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    return readOutput<QuoteDiagnosisResult>(response, "Não foi possível montar o diagnóstico agora.");
  }

  async createLeadWithQuote(input: Parameters<IPublicQuoteService["createLeadWithQuote"]>[0]): Promise<{ token: string }> {
    const response = await fetch(`${API_CLIENT_BASE}/integrations/lead-form/quote`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...input, ...tracking() }),
    });
    return readOutput<{ token: string }>(response, "Não foi possível criar o lead com a cotação.");
  }
}

export const publicQuoteService: IPublicQuoteService = new PublicQuoteService();
