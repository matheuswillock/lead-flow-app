import { NextRequest } from "next/server"
import { z } from "zod"
import { cancelDirectoryPaymentUseCase } from "@/app/api/useCases/teamDirectory/teamDirectoryComposition"
import { runDirectoryRoute } from "../../directoryRoute"

const paymentIdSchema = z.uuid("Pagamento inválido")

/**
 * DELETE /api/v1/manager/[supabaseId]/team-directory/payments/[paymentId]
 * Cancela um usuário ou time que ainda aguarda pagamento.
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ supabaseId: string; paymentId: string }> }
) {
  const { supabaseId, paymentId } = await params
  return runDirectoryRoute({ request, supabaseId, name: "DELETE payment" }, (actor) =>
    cancelDirectoryPaymentUseCase.execute({ actor, paymentId: paymentIdSchema.parse(paymentId) })
  )
}
