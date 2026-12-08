import { NextRequest, NextResponse, connection } from "next/server";
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted";
import { subscriptionInvoicePdfUseCase } from "@/app/api/useCases/subscriptionInvoicePdf/subscriptionInvoicePdfComposition";
import type { GenerateInvoicePdfResult } from "@/app/api/useCases/subscriptionInvoicePdf/ISubscriptionInvoicePdfUseCase";
import { requireSubscriptionManagementAccess } from "../../../requireSubscriptionManagementAccess";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ invoiceId: string }> },
) {
  await connection();

  try {
    const accessDeniedResponse = await requireSubscriptionManagementAccess(request, "read");
    if (accessDeniedResponse) {
      return accessDeniedResponse;
    }

    const authenticatedSupabaseId = request.headers.get("x-supabase-user-id")!;
    const { searchParams } = new URL(request.url);
    const supabaseIdParam = searchParams.get("supabaseId");

    if (supabaseIdParam && supabaseIdParam !== authenticatedSupabaseId) {
      return NextResponse.json(
        {
          isValid: false,
          successMessages: [],
          errorMessages: ["Acesso negado para baixar fatura de outro usuário"],
          result: null,
        },
        { status: 403 },
      );
    }

    const { invoiceId } = await context.params;
    const result = await subscriptionInvoicePdfUseCase.execute({
      supabaseId: authenticatedSupabaseId,
      invoiceId,
    });

    if (!result.isValid || !result.result) {
      const notFound = result.errorMessages?.includes("Fatura não encontrada");
      return NextResponse.json(result, { status: notFound ? 404 : 400 });
    }

    const { pdfBytes, fileName } = result.result as GenerateInvoicePdfResult;
    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    rethrowIfPrerenderInterrupted(error);
    console.error("[GET /api/v1/subscription-management/invoices/[invoiceId]/pdf] Erro inesperado:", error);
    return NextResponse.json(
      {
        isValid: false,
        successMessages: [],
        errorMessages: ["Erro inesperado ao gerar PDF da fatura"],
        result: null,
      },
      { status: 500 },
    );
  }
}
