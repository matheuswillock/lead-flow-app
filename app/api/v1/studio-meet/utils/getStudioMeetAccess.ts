import type { NextRequest } from "next/server"
import { featureAccessUseCase } from "@/app/api/useCases/featureAccess/FeatureAccessUseCase"
import { getTeamAccess, type TeamAccess } from "@/app/api/v1/utils/teamAccess"
import { FEATURE_SLUGS } from "@/lib/features/feature-slugs"
import { Output } from "@/lib/output"

export type StudioMeetAccessResult =
  | { access: TeamAccess; error?: never; status?: never }
  | { access?: never; error: Output; status: number }

export async function getStudioMeetAccess(
  request: NextRequest,
  expectedTeamId?: string,
): Promise<StudioMeetAccessResult> {
  const teamAccess = await getTeamAccess(request)
  if (teamAccess.error) {
    return { error: teamAccess.error, status: teamAccess.status }
  }

  if (expectedTeamId && teamAccess.access.teamId !== expectedTeamId) {
    return {
      error: new Output(false, [], ["Time ativo não corresponde ao time solicitado."], null),
      status: 403,
    }
  }

  const featureOutput = await featureAccessUseCase.execute({
    profileId: teamAccess.access.profileId,
    managerId: teamAccess.access.managerId,
    activeTeamId: teamAccess.access.teamId,
    teamContext: {
      isMaster: teamAccess.access.isMaster,
      role: teamAccess.access.teamMember.role,
      functions: teamAccess.access.teamMember.functions,
      canManageAccountTeams: teamAccess.access.canManageAccountTeams,
      canCreateAccountUsers: teamAccess.access.canCreateAccountUsers,
    },
  })

  if (!featureOutput.isValid) {
    return {
      error: new Output(false, [], ["Não foi possível validar o acesso ao Studio Meet."], null),
      status: 403,
    }
  }

  const slugs = (featureOutput.result as { slugs?: string[] } | null)?.slugs ?? []
  if (!slugs.includes(FEATURE_SLUGS.STUDIO_MEET)) {
    return {
      error: new Output(false, [], ["Studio Meet (Beta) não está habilitado para este time."], null),
      status: 403,
    }
  }

  return { access: teamAccess.access }
}
