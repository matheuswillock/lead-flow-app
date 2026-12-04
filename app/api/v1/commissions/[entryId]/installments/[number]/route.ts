import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { commissionUseCase } from "@/app/api/useCases/commission/CommissionUseCase";
import { commissionResponse, invalidBody, readJsonBody, resolveCommissionAccess } from "../../../_shared";

type RouteContext = { params: Promise<{ entryId: string; number: string }> };

const paramsSchema = z.object({
  entryId: z.string().uuid(),
  number: z.coerce.number().int().min(1).max(100),
});

const bodySchema = z.object({ received: z.boolean() });

export async function PATCH(request: NextRequest, { params }: RouteContext): Promise<NextResponse> {
  console.info("[CommissionInstallmentRoute][PATCH] Received request");

  const access = await resolveCommissionAccess(request);
  if (access.response) return access.response;

  const parsedParams = paramsSchema.safeParse(await params);
  if (!parsedParams.success) return invalidBody("Parcela inválida");

  const body = bodySchema.safeParse(await readJsonBody(request));
  if (!body.success) return invalidBody("Informe se a parcela foi recebida");

  return commissionResponse(
    await commissionUseCase.setInstallmentReceived(
      access.scope,
      parsedParams.data.entryId,
      parsedParams.data.number,
      body.data.received,
    ),
  );
}
