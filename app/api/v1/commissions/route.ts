import { NextRequest, NextResponse, connection } from "next/server";
import { z } from "zod";
import { currentYearIn } from "@/lib/commissions/commissionSchedule";
import { commissionUseCase } from "@/app/api/useCases/commission/CommissionUseCase";
import {
  commissionResponse,
  commissionWriteSchema,
  invalidBody,
  readJsonBody,
  resolveCommissionAccess,
} from "./_shared";

const yearSchema = z.coerce.number().int().min(2000).max(2100);

const createSchema = commissionWriteSchema.and(
  z.object({ leadFinalizedId: z.string().uuid().nullish().transform((value) => value ?? null) }),
);

export async function GET(request: NextRequest): Promise<NextResponse> {
  await connection();
  console.info("[CommissionsRoute][GET] Received request");

  const access = await resolveCommissionAccess(request);
  if (access.response) return access.response;

  const rawYear = new URL(request.url).searchParams.get("year") ?? String(currentYearIn(access.scope.timeZone));
  const year = yearSchema.safeParse(rawYear);
  if (!year.success) return invalidBody("Ano inválido");

  return commissionResponse(await commissionUseCase.getOverview(access.scope, year.data));
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  console.info("[CommissionsRoute][POST] Received request");

  const access = await resolveCommissionAccess(request);
  if (access.response) return access.response;

  const parsed = createSchema.safeParse(await readJsonBody(request));
  if (!parsed.success) return invalidBody(parsed.error.issues[0]?.message ?? "Dados inválidos");

  return commissionResponse(await commissionUseCase.create(access.scope, parsed.data), 201);
}
