import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { commissionUseCase } from "@/app/api/useCases/commission/CommissionUseCase";
import {
  commissionResponse,
  commissionWriteSchema,
  invalidBody,
  readJsonBody,
  resolveCommissionAccess,
} from "../_shared";

type RouteContext = { params: Promise<{ entryId: string }> };

const entryIdSchema = z.string().uuid();

export async function PATCH(request: NextRequest, { params }: RouteContext): Promise<NextResponse> {
  console.info("[CommissionEntryRoute][PATCH] Received request");

  const access = await resolveCommissionAccess(request);
  if (access.response) return access.response;

  const entryId = entryIdSchema.safeParse((await params).entryId);
  if (!entryId.success) return invalidBody("Comissão inválida");

  const parsed = commissionWriteSchema.safeParse(await readJsonBody(request));
  if (!parsed.success) return invalidBody(parsed.error.issues[0]?.message ?? "Dados inválidos");

  return commissionResponse(await commissionUseCase.update(access.scope, entryId.data, parsed.data));
}

export async function DELETE(request: NextRequest, { params }: RouteContext): Promise<NextResponse> {
  console.info("[CommissionEntryRoute][DELETE] Received request");

  const access = await resolveCommissionAccess(request);
  if (access.response) return access.response;

  const entryId = entryIdSchema.safeParse((await params).entryId);
  if (!entryId.success) return invalidBody("Comissão inválida");

  return commissionResponse(await commissionUseCase.remove(access.scope, entryId.data));
}
