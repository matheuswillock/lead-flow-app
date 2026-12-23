import { NextRequest, NextResponse } from "next/server";
import { getTeamAccess } from "@/app/api/v1/utils/teamAccess";
import { Output } from "@/lib/output";
import { leadTagUseCase } from "@/app/api/useCases/leads/LeadTagUseCase";
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted";
import { z } from "zod";

const updateTagSchema = z.object({
  name: z.string().trim().min(1).max(40),
  color: z.string().regex(/^#[\da-fA-F]{6}$/),
});

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ tagId: string }> }
) {
  try {
    const teamAccess = await getTeamAccess(request);
    if (teamAccess.error) {
      return NextResponse.json(teamAccess.error, { status: teamAccess.status });
    }

    const { tagId } = await params;
    const parsed = updateTagSchema.safeParse(await request.json());
    if (!tagId || !parsed.success) {
      const output = new Output(false, [], ["Nome e cor válidos são obrigatórios"], null);
      return NextResponse.json(output, { status: 400 });
    }

    const result = await leadTagUseCase.updateTeamTag(
      teamAccess.access.teamId,
      tagId,
      parsed.data.name,
      parsed.data.color,
    );
    if (!result.isValid) {
      const status = result.errorMessages.some((message) => message.includes("não encontrada")) ? 404 : 400;
      return NextResponse.json(result, { status });
    }
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    rethrowIfPrerenderInterrupted(error);
    console.error("[LeadTagByIdRoute][PATCH] Erro ao atualizar etiqueta:", error);
    const output = new Output(false, [], ["Erro interno do servidor"], null);
    return NextResponse.json(output, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ tagId: string }> }
) {
  try {
    const teamAccess = await getTeamAccess(request);
    if (teamAccess.error) {
      return NextResponse.json(teamAccess.error, { status: teamAccess.status });
    }

    const { tagId } = await params;
    if (!tagId) {
      const output = new Output(false, [], ["ID da tag é obrigatório"], null);
      return NextResponse.json(output, { status: 400 });
    }

    const result = await leadTagUseCase.deleteTeamTag(teamAccess.access.teamId, tagId, {
      actorProfileId: teamAccess.access.profileId,
      source: "app",
    });
    if (!result.isValid) {
      const status = result.errorMessages.some((m) => m.includes("não encontrada")) ? 404 : 400;
      return NextResponse.json(result, { status });
    }

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    rethrowIfPrerenderInterrupted(error);
    console.error("[LeadTagByIdRoute][DELETE] Erro ao remover tag:", error);
    const output = new Output(false, [], ["Erro interno do servidor"], null);
    return NextResponse.json(output, { status: 500 });
  }
}
