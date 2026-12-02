import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Output } from "@/lib/output";
import { getTeamAccess } from "@/app/api/v1/utils/teamAccess";
import { isManagerLikeRole } from "@/lib/roles";
import type { CommissionErrorCode, CommissionScope } from "@/app/api/useCases/commission/ICommissionUseCase";

const ISO_DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

/** Recusa datas que o calendário não tem (ex.: 2026-02-31), que o `Date` empurraria para o mês seguinte. */
export function isRealCalendarDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  return new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value;
}

const optionalText = z
  .string()
  .trim()
  .max(500)
  .nullish()
  .transform((value) => value || null);

/** Corpo comum de criação e edição. O teto de percentual é de cada corretora; 1000% só barra erro de digitação. */
export const commissionWriteSchema = z
  .object({
    clientName: z.string().trim().min(1, "Informe o cliente").max(200),
    operadora: z.string().trim().min(1, "Informe a operadora").max(120),
    sdrId: z.string().uuid().nullish().transform((value) => value ?? null),
    closerId: z.string().uuid({ message: "Escolha o closer" }),
    origin: optionalText,
    production: optionalText,
    saleAmount: z.number().positive("O valor da venda precisa ser maior que zero").max(10_000_000),
    commissionPercent: z.number().positive("O percentual precisa ser maior que zero").max(1000, "Percentual acima de 1000%"),
    startDate: z.string().refine(isRealCalendarDate, "Vigência inválida"),
    isAdvanced: z.boolean().default(false),
    advanceFeePercent: z.number().min(0).lt(100, "Taxa precisa ser menor que 100%").nullish().transform((value) => value ?? null),
    notes: z.string().trim().max(2000).nullish().transform((value) => value || null),
  })
  .transform((data) => ({ ...data, advanceFeePercent: data.isAdvanced ? data.advanceFeePercent : null }));

export type CommissionAccessResult =
  | { scope: CommissionScope; response?: never }
  | { scope?: never; response: NextResponse };

/** Comissões é tela de gestor, como a Carteira para quem não é closer. */
export async function resolveCommissionAccess(request: NextRequest): Promise<CommissionAccessResult> {
  const teamAccess = await getTeamAccess(request);
  if (teamAccess.error) {
    return { response: NextResponse.json(teamAccess.error, { status: teamAccess.status }) };
  }

  const { teamId, profileId, teamMember, userTimezone } = teamAccess.access;
  if (!isManagerLikeRole(teamMember.role)) {
    return {
      response: NextResponse.json(
        new Output(false, [], ["Acesso negado: somente gestores acessam as comissões"], null),
        { status: 403 },
      ),
    };
  }

  return { scope: { teamId, profileId, timeZone: userTimezone } };
}

const STATUS_BY_ERROR_CODE: Record<CommissionErrorCode, number> = {
  not_found: 404,
  invalid: 422,
};

export function commissionResponse(output: Output, successStatus = 200): NextResponse {
  if (output.isValid) return NextResponse.json(output, { status: successStatus });
  const errorCode = (output.result as { errorCode?: CommissionErrorCode } | null)?.errorCode;
  return NextResponse.json(output, { status: errorCode ? STATUS_BY_ERROR_CODE[errorCode] : 500 });
}

export function invalidBody(message: string): NextResponse {
  return NextResponse.json(new Output(false, [], [message], null), { status: 400 });
}

export async function readJsonBody(request: NextRequest): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}
