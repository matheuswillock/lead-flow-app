import { NextRequest, NextResponse, connection } from "next/server";
import { addOnCheckoutUseCase } from "@/app/api/useCases/addOnCheckout/AddOnCheckoutUseCase";
import { requireAddOnCheckoutAccess } from "../requireAddOnCheckoutAccess";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ pendingActionId: string }> }
) {
  await connection();

  try {
    const { pendingActionId } = await params;

    const denied = await requireAddOnCheckoutAccess(request, pendingActionId);
    if (denied) return denied;

    const result = await addOnCheckoutUseCase.getCheckoutDetails(pendingActionId);

    return NextResponse.json(result, {
      status: result.isValid ? 200 : 404,
    });
  } catch (error: any) {
    console.error("[GET /api/v1/addon-checkout/[id]][GET]", error);
    return NextResponse.json(
      {
        isValid: false,
        successMessages: [],
        errorMessages: [error.message || "Erro ao buscar detalhes do checkout"],
        result: null,
      },
      { status: 500 }
    );
  }
}
