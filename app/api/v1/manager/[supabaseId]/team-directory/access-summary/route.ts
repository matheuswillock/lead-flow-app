import { NextRequest, connection } from "next/server"
import { getTeamDirectoryUseCase } from "@/app/api/useCases/teamDirectory/teamDirectoryComposition"
import { runDirectoryRoute } from "../directoryRoute"

/**
 * GET /api/v1/manager/[supabaseId]/team-directory/access-summary
 * Último acesso e último e-mail de acesso de cada usuário visível.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ supabaseId: string }> }) {
  await connection()
  const { supabaseId } = await params
  return runDirectoryRoute({ request, supabaseId, name: "GET access-summary" }, (actor) =>
    getTeamDirectoryUseCase.getAccessSummary(actor)
  )
}
