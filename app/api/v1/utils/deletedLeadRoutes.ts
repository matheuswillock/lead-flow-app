import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { Output } from "@/lib/output"
import { getTeamAccess, isManagerOrMaster, type TeamAccess } from "@/app/api/v1/utils/teamAccess"
import { getBackofficeAccess } from "@/app/api/v1/backoffice/utils/getBackofficeAccess"
import { requireManagerAccess } from "@/app/api/v1/backoffice/utils/requireManagerAccess"
import {
  deletedLeadListParamsSchema,
  readDeletedLeadParams,
  type DeletedLeadListParams,
} from "@/app/api/useCases/deletedLeads/deletedLeadQuery"

export const DELETED_LEADS_MANAGER_DENIED_MESSAGE =
  "Apenas o master ou o gerente do time pode acessar a lixeira de leads."
export const DELETED_LEADS_INVALID_BODY_MESSAGE = "Corpo da requisição inválido."

const UUID_PATTERN = z.uuid()

/**
 * Acesso de master ou gerente ao time da requisição (time resolvido e checado no servidor).
 * Sem time, sem membro ou operador: 403 ou a resposta de erro do próprio teamAccess.
 */
export async function requireDeletedLeadsTeamAccess(
  request: NextRequest,
): Promise<{ access: TeamAccess } | { response: NextResponse }> {
  const teamAccess = await getTeamAccess(request);
  if (teamAccess.error) {
    return { response: NextResponse.json(teamAccess.error, { status: teamAccess.status }) };
  }
  if (!isManagerOrMaster(teamAccess.access)) return { response: forbiddenDeletedLeads() };
  return { access: teamAccess.access };
}

/** Operador do backoffice com permissão de gerente (operador recebe 403). Sem rota de purga. */
export async function requireDeletedLeadsBackofficeAccess(
  request: NextRequest,
): Promise<{ profileId: string } | { response: NextResponse }> {
  const result = await getBackofficeAccess(request);
  if (result.error) {
    return { response: NextResponse.json(result.error, { status: result.status }) };
  }
  const denied = requireManagerAccess(result.access);
  if (denied) return { response: denied };
  return { profileId: result.access.profileId };
}

/** Id que não é UUID nunca chega ao banco: responde "não encontrado" como um id ausente. */
export function isLeadId(value: string): boolean {
  return UUID_PATTERN.safeParse(value).success
}

export function jsonOutput(output: Output, status: number, headers?: Record<string, string>): NextResponse {
  return NextResponse.json(output, { status, headers })
}

export function badRequest(message: string): NextResponse {
  return jsonOutput(new Output(false, [], [message], null), 400)
}

export function forbiddenDeletedLeads(): NextResponse {
  return jsonOutput(new Output(false, [], [DELETED_LEADS_MANAGER_DENIED_MESSAGE], null), 403)
}

export function notFoundDeletedLead(): NextResponse {
  return jsonOutput(new Output(false, [], ["Lead excluído não encontrado."], { status: "not_found" }), 404)
}

/** Lê e valida a query da lista. Devolve a resposta 400 quando algo não bate. */
export function parseDeletedLeadListParams(
  searchParams: URLSearchParams,
): { params: DeletedLeadListParams } | { response: NextResponse } {
  const parsed = deletedLeadListParamsSchema.safeParse(readDeletedLeadParams(searchParams))
  if (!parsed.success) {
    return { response: badRequest(parsed.error.issues[0]?.message ?? "Parâmetros inválidos.") }
  }
  return { params: parsed.data }
}

/** Corpo JSON validado. Corpo ausente ou malformado vira 400 com a mensagem genérica. */
export async function parseJsonBody<T>(
  request: Request,
  schema: z.ZodType<T>,
): Promise<{ data: T } | { response: NextResponse }> {
  const body: unknown = await request.json().catch(() => undefined)
  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    return { response: badRequest(parsed.error.issues[0]?.message ?? DELETED_LEADS_INVALID_BODY_MESSAGE) }
  }
  return { data: parsed.data }
}

/** Restauração: restaurado 200; não encontrado 404; mesclado, conflito e time excluído 409. */
export function restoreHttpStatus(output: Output): number {
  if (output.isValid) return 200
  return output.result?.status === "not_found" ? 404 : 409
}

export const purgeBodySchema = z.object({
  confirmLeadCode: z
    .string({ message: "Informe o código do lead para confirmar." })
    .trim()
    .min(1, "Informe o código do lead para confirmar.")
    .max(64, "Código de confirmação muito longo."),
})

const restoreKindSchema = z.enum(["studio", "backoffice"], { message: "Tipo de lead inválido." })

const restoreItemShape = {
  kind: restoreKindSchema,
  teamId: z.uuid({ message: "Time inválido." }).optional(),
}

/** Um lead de estúdio sempre diz o time: a restauração é feita dentro dele. */
function requiresTeamForStudio(value: { kind: "studio" | "backoffice"; teamId?: string }): boolean {
  return value.kind !== "studio" || Boolean(value.teamId)
}

const STUDIO_TEAM_MESSAGE = { message: "Informe o time do lead de estúdio.", path: ["teamId"] }

export const backofficeRestoreBodySchema = z
  .object(restoreItemShape)
  .refine(requiresTeamForStudio, STUDIO_TEAM_MESSAGE)

export const backofficeRestoreBatchBodySchema = z.object({
  items: z
    .array(
      z
        .object({ leadId: z.uuid({ message: "Lead inválido." }), ...restoreItemShape })
        .refine(requiresTeamForStudio, STUDIO_TEAM_MESSAGE),
    )
    .min(1, "Informe ao menos um lead.")
    .max(100, "Restaure no máximo 100 leads por vez."),
})

/** Purga: rota de quem tem o time; o status do caso de uso vira o HTTP. */
export function purgeHttpStatus(output: Output): number {
  if (output.isValid) return 200
  switch (output.result?.status) {
    case "paused":
      return 429
    case "not_found":
      return 404
    default:
      return 400
  }
}
