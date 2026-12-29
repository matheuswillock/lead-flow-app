type PendingActionPayload = Record<string, unknown>

export function readPendingActionPayload(payload: unknown): PendingActionPayload {
  return payload && typeof payload === "object" && !Array.isArray(payload) ? (payload as PendingActionPayload) : {}
}

export function readPayloadCharge(payload: PendingActionPayload): number {
  const totalCharge = Number(payload.totalCharge ?? 0)
  if (Number.isFinite(totalCharge) && totalCharge > 0) return totalCharge
  const billingDelta = Number(payload.billingDelta ?? 0)
  return Number.isFinite(billingDelta) && billingDelta > 0 ? billingDelta : 0
}

function readPayloadString(payload: PendingActionPayload, keys: string[]): string | null {
  for (const key of keys) {
    const value = payload[key]
    if (typeof value === "string" && value.trim()) return value.trim()
  }
  return null
}

/**
 * Quem cria a ação pendente guarda o alvo em chaves diferentes:
 * - add_member: profileName / profileEmail
 * - add_user (antigo): operatorName / operatorEmail
 * - create_team: teamName / name
 */
export function resolvePendingActionTarget(payload: PendingActionPayload): {
  name: string | null
  email: string | null
} {
  return {
    name: readPayloadString(payload, ["name", "profileName", "operatorName", "teamName"]),
    email: readPayloadString(payload, ["email", "profileEmail", "operatorEmail"]),
  }
}

export function buildPendingActionDescription(actionType: string, payload: PendingActionPayload): string {
  const { name, email } = resolvePendingActionTarget(payload)
  if (actionType === "create_team") return name ? `Time: ${name}` : "Add-on time"
  if (name && email) return `${name} (${email})`
  return email ?? name ?? "Add-on usuário"
}
