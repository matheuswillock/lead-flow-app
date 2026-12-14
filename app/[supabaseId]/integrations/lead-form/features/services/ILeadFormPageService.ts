import type { LeadFormQuoteSettings } from "../context/LeadFormPageTypes";

/**
 * Fatia ISP do `IIntegrationsService` específica da página do Formulário de
 * Captação — copiar a URL e a configuração da aba Cotação; nunca o webhook
 * legado ou o pixel, que também vivem naquele service compartilhado.
 */
export interface ILeadFormPageService {
  copyToClipboard(value: string): Promise<boolean>;
  getQuoteSettings(input: { supabaseId: string; teamId: string }): Promise<LeadFormQuoteSettings>;
  updateQuoteSettings(input: { supabaseId: string; teamId: string; quoteEnabled: boolean }): Promise<LeadFormQuoteSettings>;
}
