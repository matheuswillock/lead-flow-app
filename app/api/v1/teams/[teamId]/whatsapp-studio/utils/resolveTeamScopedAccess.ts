import { NextResponse, type NextRequest } from "next/server"
import { getTeamAccess, type TeamAccess } from "@/app/api/v1/utils/teamAccess"
import { Output } from "@/lib/output"

export type TeamRouteAuthResult =
  | { access: TeamAccess; errorResponse?: never }
  | { access?: never; errorResponse: NextResponse }

export async function resolveTeamScopedAccess(
  request: NextRequest,
  teamId: string,
): Promise<TeamRouteAuthResult> {
  const auth = await getTeamAccess(request)
  if (auth.error) {
    return { errorResponse: NextResponse.json(auth.error, { status: auth.status }) }
  }
  if (auth.access.teamId !== teamId) {
    return {
      errorResponse: NextResponse.json(
        new Output(false, [], ["Acesso negado para este time"], null),
        { status: 403 },
      ),
    }
  }
  return { access: auth.access }
}
