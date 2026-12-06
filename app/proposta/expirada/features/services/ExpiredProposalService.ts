import type { IExpiredProposalService } from "./IExpiredProposalService"

export const expiredProposalService: IExpiredProposalService = {
  resolveSafeWhatsAppUrl(raw?: string): string {
    const fallback =
      "https://wa.me/5511939534668?text=" +
      encodeURIComponent("Olá! Minha proposta venceu e gostaria de conversar sobre uma nova condição.")

    if (!raw) return fallback
    try {
      const parsed = new URL(raw)
      if (parsed.protocol === "https:" && (parsed.hostname === "wa.me" || parsed.hostname === "api.whatsapp.com")) {
        return parsed.toString()
      }
    } catch {
      // URL inválida: usa fallback seguro
    }
    return fallback
  },
}
