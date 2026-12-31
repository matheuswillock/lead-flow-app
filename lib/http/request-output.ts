import type { Output } from "@/lib/output"

export type OutputResponse<T> =
  | { ok: true; data: T; message: string | null }
  | { ok: false; status: number; message: string }

const CONNECTION_ERROR = "Sem conexão com o sistema. Confira sua internet e tente de novo."
const UNKNOWN_ERROR = "Não foi possível concluir. Tente de novo em instantes."

/** Chama uma API que responde `Output` e devolve o conteúdo ou a mensagem pronta para a tela. */
export async function requestOutput<T>(url: string, init?: RequestInit): Promise<OutputResponse<T>> {
  let response: Response
  try {
    response = await fetch(url, init)
  } catch {
    return { ok: false, status: 0, message: CONNECTION_ERROR }
  }
  const output: Output | null = await response.json().catch(() => null)
  if (!response.ok || !output?.isValid) {
    return { ok: false, status: response.status, message: output?.errorMessages?.[0] ?? UNKNOWN_ERROR }
  }
  return { ok: true, data: output.result as T, message: output.successMessages[0] ?? null }
}

export function jsonRequest(method: "POST" | "PUT" | "PATCH" | "DELETE", body: unknown): RequestInit {
  return { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
}
