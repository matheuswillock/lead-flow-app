import { NextResponse, type NextRequest } from "next/server"
import { Output } from "@/lib/output"
import { getTeamAccess } from "@/app/api/v1/utils/teamAccess"
import { featureWaitlistUseCase } from "@/app/api/useCases/featureWaitlist/FeatureWaitlistUseCase"
import type { FeatureWaitlistUseCaseErrorCode } from "@/app/api/useCases/featureWaitlist/FeatureWaitlistUseCase"

function resolveErrorStatus(result: unknown): number {
  const code =
    result && typeof result === "object" && "code" in result
      ? (result as { code?: FeatureWaitlistUseCaseErrorCode }).code
      : undefined
  switch (code) {
    case "FORBIDDEN":
      return 403
    case "NOT_FOUND":
      return 404
    case "INTERNAL":
      return 500
    default:
      return 400
  }
}

export async function GET(request: NextRequest) {
  try {
    const teamAccess = await getTeamAccess(request)
    if (teamAccess.error) {
      return NextResponse.json(teamAccess.error, { status: teamAccess.status })
    }

    const featureSlug = request.nextUrl.searchParams.get("featureSlug") ?? ""
    const output = await featureWaitlistUseCase.getStatus({
      profileId: teamAccess.access.profileId,
      teamId: teamAccess.access.teamId,
      isMaster: teamAccess.access.isMaster,
      role: teamAccess.access.teamMember.role,
      featureSlug,
    })

    return NextResponse.json(output, {
      status: output.isValid ? 200 : resolveErrorStatus(output.result),
    })
  } catch (error) {
    console.error("[FeaturesWaitlistRoute][GET]", error)
    return NextResponse.json(
      new Output(false, [], ["Erro ao consultar lista de espera"], null),
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const teamAccess = await getTeamAccess(request)
    if (teamAccess.error) {
      return NextResponse.json(teamAccess.error, { status: teamAccess.status })
    }

    const body = (await request.json().catch(() => null)) as {
      featureSlug?: unknown
      contactPhone?: unknown
      notes?: unknown
    } | null

    const featureSlug = typeof body?.featureSlug === "string" ? body.featureSlug : ""
    const contactPhone = typeof body?.contactPhone === "string" ? body.contactPhone : null
    const notes = typeof body?.notes === "string" ? body.notes : null

    const output = await featureWaitlistUseCase.join({
      profileId: teamAccess.access.profileId,
      teamId: teamAccess.access.teamId,
      isMaster: teamAccess.access.isMaster,
      role: teamAccess.access.teamMember.role,
      featureSlug,
      contactPhone,
      notes,
    })

    return NextResponse.json(output, {
      status: output.isValid ? 200 : resolveErrorStatus(output.result),
    })
  } catch (error) {
    console.error("[FeaturesWaitlistRoute][POST]", error)
    return NextResponse.json(
      new Output(false, [], ["Erro ao entrar na lista de espera"], null),
      { status: 500 }
    )
  }
}
