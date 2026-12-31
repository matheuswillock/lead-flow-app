import { API_CLIENT_BASE } from "@/lib/route-map"

export async function startDialerLeadCall(input: {
  readonly leadId: string
  readonly teamId: string
}): Promise<void> {
  const response = await fetch(`${API_CLIENT_BASE}/discador/operator/calls`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-team-id": input.teamId,
    },
    body: JSON.stringify({ leadId: input.leadId }),
  })

  const data = (await response.json().catch(() => null)) as {
    isValid?: boolean
    errorMessages?: string[]
  } | null

  if (!response.ok || !data?.isValid) {
    const message = data?.errorMessages?.find((msg) => Boolean(msg?.trim()))
    throw new Error(message || "Não foi possível iniciar a ligação pela discadora.")
  }
}
