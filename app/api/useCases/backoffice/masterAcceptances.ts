import { ACCEPTED_LEGAL_DOCUMENTS } from "@/lib/legal/terms-acceptance"

export type MasterAcceptanceSource = "renewal" | "pending_action"

export type MasterAcceptanceItem = {
  id: string
  source: MasterAcceptanceSource
  actionType: string | null
  acceptedAt: string
  version: string
  documents: string[]
}

type RenewalAcceptanceRow = { id: string; termsAcceptedAt: Date | null; termsVersion: string | null }
type PendingActionAcceptanceRow = { id: string; actionType: string; payload: unknown }

const VERSION_NOT_INFORMED = "não informada"

function readPayloadAcceptance(payload: unknown): { acceptedAt: string; version: string } | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null
  const { termsAcceptedAt, termsVersion } = payload as Record<string, unknown>
  if (typeof termsAcceptedAt !== "string") return null
  return {
    acceptedAt: termsAcceptedAt,
    version: typeof termsVersion === "string" ? termsVersion : VERSION_NOT_INFORMED,
  }
}

/** Aceites do cliente: renovações (coluna própria) e ações pendentes (carimbo no payload), mais recente primeiro. */
export function buildMasterAcceptances(
  renewals: RenewalAcceptanceRow[],
  pendingActions: PendingActionAcceptanceRow[],
): MasterAcceptanceItem[] {
  const fromRenewals = renewals.flatMap((renewal) =>
    renewal.termsAcceptedAt
      ? [{
          id: renewal.id,
          source: "renewal" as const,
          actionType: null,
          acceptedAt: renewal.termsAcceptedAt.toISOString(),
          version: renewal.termsVersion ?? VERSION_NOT_INFORMED,
          documents: [...ACCEPTED_LEGAL_DOCUMENTS],
        }]
      : [],
  )
  const fromActions = pendingActions.flatMap((action) => {
    const acceptance = readPayloadAcceptance(action.payload)
    return acceptance
      ? [{
          id: action.id,
          source: "pending_action" as const,
          actionType: action.actionType,
          acceptedAt: acceptance.acceptedAt,
          version: acceptance.version,
          documents: [...ACCEPTED_LEGAL_DOCUMENTS],
        }]
      : []
  })
  return [...fromRenewals, ...fromActions].sort((a, b) => b.acceptedAt.localeCompare(a.acceptedAt))
}
