import { NextRequest, connection } from "next/server"
import { getTeamDirectoryUseCase } from "@/app/api/useCases/teamDirectory/teamDirectoryComposition"
import { runDirectoryRoute } from "./directoryRoute"

/**
 * GET /api/v1/manager/[supabaseId]/team-directory
 * Usuários, times, vagas, links e pendências que o master ou manager pode gerenciar.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ supabaseId: string }> }) {
  await connection()
  const { supabaseId } = await params
  return runDirectoryRoute({ request, supabaseId, name: "GET" }, (actor) => getTeamDirectoryUseCase.execute(actor))
}
