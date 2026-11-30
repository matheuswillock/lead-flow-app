import { NextRequest, NextResponse } from "next/server";
import { Output } from "@/lib/output";
import { UUID_RE } from "@/lib/proxy/route-access";
import { addOnCheckoutAccessUseCase } from "@/app/api/useCases/addOnCheckout/addOnCheckoutAccessComposition";
import { ADD_ON_CHECKOUT_NOT_FOUND_MESSAGE } from "@/app/api/useCases/addOnCheckout/AddOnCheckoutAccessUseCase";

function reject(message: string, status: number) {
  return NextResponse.json(new Output(false, [], [message], null), { status });
}

/**
 * Exige sessão (header `x-supabase-user-id`, que o proxy define e nunca aceita do cliente) e que
 * o usuário possa agir sobre a ação pendente. Devolve a resposta de erro, ou null quando liberado.
 */
export async function requireAddOnCheckoutAccess(
  request: NextRequest,
  pendingActionId: string
): Promise<NextResponse | null> {
  const supabaseId = request.headers.get("x-supabase-user-id");
  if (!supabaseId) return reject("Não autenticado", 401);
  if (!UUID_RE.test(pendingActionId)) return reject(ADD_ON_CHECKOUT_NOT_FOUND_MESSAGE, 404);

  const decision = await addOnCheckoutAccessUseCase.authorize(pendingActionId, supabaseId);
  if (decision.isValid) return null;

  return NextResponse.json(decision, { status: decision.result === "not_found" ? 404 : 403 });
}
