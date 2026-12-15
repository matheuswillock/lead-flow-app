import type { PurchaseConfirmedEventInput } from "@/app/api/services/backofficeEventNotifier/IBackofficeEventNotifierService"

/**
 * Dispara a notificação de compra confirmada de forma isolada e não-bloqueante.
 * Falhas de rede ou configuração nunca devem interromper a liquidação do pagamento.
 */
export async function emitPurchaseConfirmedNotification(
  input: PurchaseConfirmedEventInput
): Promise<void> {
  try {
    const { backofficeEventNotifierUseCase } = await import(
      "@/app/api/useCases/backofficeEventNotifier/BackofficeEventNotifierUseCase"
    )
    await backofficeEventNotifierUseCase.notifyPurchaseConfirmed(input)
  } catch (error) {
    console.error("[BackofficeEventNotifier][emitPurchaseConfirmedNotification]", {
      saleOrigin: input.saleOrigin,
      paymentId: input.paymentId,
      error,
    })
  }
}
