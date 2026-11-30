import { NextRequest, NextResponse } from "next/server";
import { addOnCheckoutUseCase } from "@/app/api/useCases/addOnCheckout/AddOnCheckoutUseCase";
import { failedOutputStatus } from "@/lib/payment-methods/route-guard";
import { requireAddOnCheckoutAccess } from "../../requireAddOnCheckoutAccess";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ pendingActionId: string }> }
) {
  try {
    const { pendingActionId } = await params;

    const denied = await requireAddOnCheckoutAccess(request, pendingActionId);
    if (denied) return denied;

    const body = await request.json().catch(() => ({}));

    const result = await addOnCheckoutUseCase.updateBillingType(
      pendingActionId,
      body?.billingType
    );

    return NextResponse.json(result, {
      status: result.isValid ? 200 : failedOutputStatus(result),
    });
  } catch (error: any) {
    console.error("[PATCH /api/v1/addon-checkout/[id]/billing-type][PATCH]", error);
    return NextResponse.json(
      {
        isValid: false,
        successMessages: [],
        errorMessages: [error.message || "Erro ao atualizar meio de pagamento"],
        result: null,
      },
      { status: 500 }
    );
  }
}
