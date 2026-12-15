import { toast } from "@/components/smoothui/toast"
import { PROCESSING_ERROR_MESSAGE } from "./processing-error"

export type SafeActionResult<T> = { ok: true; value: T } | { ok: false }

/**
 * Envolve uma ação que chama o servidor. Qualquer falha vira um toast com a mensagem genérica;
 * o detalhe técnico vai só para o console, nunca para a tela.
 */
export async function runWithErrorToast<T>(action: () => Promise<T>): Promise<SafeActionResult<T>> {
  try {
    return { ok: true, value: await action() }
  } catch (error) {
    console.error("[runWithErrorToast]", error)
    toast.error(PROCESSING_ERROR_MESSAGE)
    return { ok: false }
  }
}
