import { API_CLIENT_BASE } from "@/lib/route-map"
import type {
  MonthlyPixOfferListResult,
  MonthlyPixOfferMasterItem,
} from "../context/BackofficeMonthlyPixOfferTypes"
import type { IBackofficeMonthlyPixOfferService } from "./IBackofficeMonthlyPixOfferService"

interface OutputResponse<T> {
  isValid: boolean
  errorMessages?: string[]
  result?: T
}

async function parseOutput<T>(response: Response): Promise<T> {
  const data = (await response.json()) as OutputResponse<T>
  if (!response.ok || !data.isValid || data.result === undefined) {
    throw new Error(data.errorMessages?.[0] ?? "Erro ao processar solicitação")
  }
  return data.result
}

export class BackofficeMonthlyPixOfferService implements IBackofficeMonthlyPixOfferService {
  async list(): Promise<MonthlyPixOfferListResult> {
    return parseOutput<MonthlyPixOfferListResult>(
      await fetch(`${API_CLIENT_BASE}/backoffice/monthly-pix-offer`, { cache: "no-store" }),
    )
  }

  async setEnabled(profileId: string, enabled: boolean): Promise<MonthlyPixOfferMasterItem> {
    return parseOutput<MonthlyPixOfferMasterItem>(
      await fetch(`${API_CLIENT_BASE}/backoffice/monthly-pix-offer/${profileId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled }),
      }),
    )
  }
}

export const backofficeMonthlyPixOfferService = new BackofficeMonthlyPixOfferService()
