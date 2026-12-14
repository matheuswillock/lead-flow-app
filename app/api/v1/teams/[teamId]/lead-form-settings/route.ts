import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Output } from "@/lib/output";
import { getTeamAccess, isManagerOrMaster } from "@/app/api/v1/utils/teamAccess";
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted";
import { invalidatePublicFormBootstrapCache } from "@/lib/cache/invalidation";
import {
  LEAD_FORM_SETTINGS_MESSAGES,
  teamLeadFormSettingsUseCase,
} from "@/app/api/useCases/teamLeadFormSettings/TeamLeadFormSettingsUseCase";

const updateSchema = z.object({ quoteEnabled: z.boolean() });

function forbidden(message: string) {
  return NextResponse.json(new Output(false, [], [message], null), { status: 403 });
}

/** Qualquer membro do time vê o estado; `canEdit` diz se ele pode alterar. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ teamId: string }> }) {
  console.info("[TeamLeadFormSettingsRoute][GET] Carregando configuração do formulário.");
  try {
    const accessResult = await getTeamAccess(request);
    if (accessResult.error) return NextResponse.json(accessResult.error, { status: accessResult.status });

    const { teamId } = await params;
    if (teamId !== accessResult.access.teamId) return forbidden("Sem acesso a este time.");

    const output = await teamLeadFormSettingsUseCase.get(teamId);
    if (output.isValid) {
      output.result = { ...(output.result as object), canEdit: isManagerOrMaster(accessResult.access) };
    }
    return NextResponse.json(output, { status: output.isValid ? 200 : 404 });
  } catch (error) {
    rethrowIfPrerenderInterrupted(error);
    console.error("[TeamLeadFormSettingsRoute][GET] Erro inesperado:", error);
    return NextResponse.json(new Output(false, [], ["Erro interno ao carregar configuração."], null), { status: 500 });
  }
}

/** Só master, manager e backoffice alteram. */
export async function PUT(request: NextRequest, { params }: { params: Promise<{ teamId: string }> }) {
  console.info("[TeamLeadFormSettingsRoute][PUT] Atualizando configuração do formulário.");
  try {
    const accessResult = await getTeamAccess(request);
    if (accessResult.error) return NextResponse.json(accessResult.error, { status: accessResult.status });

    const { teamId } = await params;
    if (teamId !== accessResult.access.teamId || !isManagerOrMaster(accessResult.access)) {
      return forbidden("Só o gerente ou o master podem alterar a cotação do formulário.");
    }

    const parsed = updateSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json(new Output(false, [], ["Informe se a cotação fica ligada."], null), { status: 400 });
    }

    const output = await teamLeadFormSettingsUseCase.updateQuoteEnabled({ teamId, enabled: parsed.data.quoteEnabled });
    if (output.isValid) {
      invalidatePublicFormBootstrapCache({ teamId });
      output.result = { ...(output.result as object), canEdit: true };
    }
    const status = output.isValid ? 200 : output.errorMessages[0] === LEAD_FORM_SETTINGS_MESSAGES.TEAM_NOT_FOUND ? 404 : 422;
    return NextResponse.json(output, { status });
  } catch (error) {
    rethrowIfPrerenderInterrupted(error);
    console.error("[TeamLeadFormSettingsRoute][PUT] Erro inesperado:", error);
    return NextResponse.json(new Output(false, [], ["Erro interno ao atualizar configuração."], null), { status: 500 });
  }
}
