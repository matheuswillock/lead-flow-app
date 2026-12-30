import type { IBackofficeClientInvoiceDetailsService } from "./IBackofficeClientInvoiceDetailsService"
import type { BackofficeClientInvoiceDetails, InvoiceHistory } from "../context/BackofficeClientInvoiceDetailsTypes"
import type { ExternalPaymentInput } from "../../../../features/context/BackofficeClientDetailsTypes"
import { submitInvoiceExternalPayment } from "../../../../features/services/submitInvoiceExternalPayment"
import { API_CLIENT_BASE } from "@/lib/route-map"

export class BackofficeClientInvoiceDetailsService
  implements IBackofficeClientInvoiceDetailsService
{
  async getById(masterId: string, invoiceId: string): Promise<BackofficeClientInvoiceDetails> {
    const response = await fetch(
      `${API_CLIENT_BASE}/backoffice/platform-users/${masterId}/invoices/${encodeURIComponent(invoiceId)}`,
      {
        cache: "no-store",
      }
    )

    const data = await response.json()

    if (!data.isValid || !data.result) {
      throw new Error(data.errorMessages?.[0] ?? "Erro ao carregar detalhes da fatura")
    }

    return data.result
  }

  async getHistory(masterId: string, invoiceId: string): Promise<InvoiceHistory> {
    const response = await fetch(
      `${API_CLIENT_BASE}/backoffice/platform-users/${masterId}/invoices/${encodeURIComponent(invoiceId)}/history`,
      { cache: "no-store" }
    )
    const data = await response.json()

    if (!data.isValid || !data.result) {
      throw new Error(data.errorMessages?.[0] ?? "Erro ao carregar o histórico da fatura")
    }

    return data.result
  }

  async notifyStatusEmail(masterId: string, invoiceId: string): Promise<{ message: string }> {
    const response = await fetch(
      `${API_CLIENT_BASE}/backoffice/platform-users/${masterId}/invoices/${encodeURIComponent(invoiceId)}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ action: "notify-status-email" }),
      }
    )

    const data = await response.json()

    if (!data.isValid) {
      throw new Error(data.errorMessages?.[0] ?? "Erro ao enviar notificação")
    }

    return {
      message: data.successMessages?.[0] ?? "Notificação enviada com sucesso",
    }
  }

  async updateInvoice(
    masterId: string,
    invoiceId: string,
    data: { value: number; dueDate: string }
  ): Promise<void> {
    const response = await fetch(
      `${API_CLIENT_BASE}/backoffice/platform-users/${masterId}/invoices/${encodeURIComponent(invoiceId)}`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(data),
      }
    )

    const json = await response.json()

    if (!json.isValid) {
      throw new Error(json.errorMessages?.[0] ?? "Erro ao atualizar a cobrança")
    }
  }

  async deleteInvoice(masterId: string, invoiceId: string): Promise<{ message: string }> {
    const response = await fetch(
      `${API_CLIENT_BASE}/backoffice/platform-users/${masterId}/invoices/${encodeURIComponent(invoiceId)}`,
      {
        method: "DELETE",
      }
    )

    const data = await response.json()

    if (!data.isValid) {
      throw new Error(data.errorMessages?.[0] ?? "Erro ao remover a cobrança")
    }

    return {
      message: data.successMessages?.[0] ?? "Cobrança removida com sucesso",
    }
  }

  markPaidExternally(
    masterId: string,
    invoiceId: string,
    input: ExternalPaymentInput
  ): Promise<{ message: string }> {
    return submitInvoiceExternalPayment(masterId, invoiceId, input)
  }
}
