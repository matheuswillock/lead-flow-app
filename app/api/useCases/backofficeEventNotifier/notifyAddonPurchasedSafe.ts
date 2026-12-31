import type { AddonPurchasedEventInput } from "@/app/api/services/backofficeEventNotifier/IBackofficeEventNotifierService"

/**
 * Dispara a notificação de compra adicional confirmada de forma isolada e não-bloqueante.
 * Falhas de rede ou configuração nunca devem interromper a liquidação do pagamento.
 */
export async function emitAddonPurchasedNotification(
  input: AddonPurchasedEventInput
): Promise<void> {
  try {
    const { backofficeEventNotifierUseCase } = await import(
      "@/app/api/useCases/backofficeEventNotifier/BackofficeEventNotifierUseCase"
    )
    await backofficeEventNotifierUseCase.notifyAddonPurchased(input)
  } catch (error) {
    console.error("[BackofficeEventNotifier][emitAddonPurchasedNotification]", {
      saleOrigin: input.saleOrigin,
      paymentId: input.paymentId,
      error,
    })
  }
}
