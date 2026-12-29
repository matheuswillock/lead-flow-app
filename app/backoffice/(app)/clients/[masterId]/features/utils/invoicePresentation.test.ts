import { describe, expect, it } from "bun:test"
import {
  formatChannelName,
  formatInvoiceDate,
  formatNotificationStatus,
  formatProviderName,
  invoiceHref,
} from "./invoicePresentation"

describe("apresentação da fatura", () => {
  it("nomeia qualquer provedor pela chave, sem lista fixa", () => {
    expect(formatProviderName("OUTRO_PSP")).toBe("Outro Psp")
    expect(formatProviderName(null)).toBe("—")
  })

  it("nomeia canal e situação de aviso conhecidos e novos", () => {
    expect(formatChannelName("email")).toBe("E-mail")
    expect(formatChannelName("push_app")).toBe("Push App")
    expect(formatNotificationStatus("delivered")).toBe("Entregue")
    expect(formatNotificationStatus("em_transito")).toBe("Em Transito")
  })

  it("mantém o dia do vencimento no fuso do operador", () => {
    expect(formatInvoiceDate("2026-06-01", "America/Sao_Paulo")).toBe("01/06/2026")
    expect(formatInvoiceDate(null, "America/Sao_Paulo")).toBe("—")
  })

  it("codifica o id da fatura no link", () => {
    expect(invoiceHref("c-1", "renewal:r-1")).toBe("/backoffice/clients/c-1/invoices/renewal%3Ar-1")
  })
})
