import { NextResponse, type NextRequest, connection } from "next/server"
import { Output } from "@/lib/output"
import { getBackofficeAccess } from "@/app/api/v1/backoffice/utils/getBackofficeAccess"
import { requireManagerAccess } from "@/app/api/v1/backoffice/utils/requireManagerAccess"
import { backofficeProposalUseCase } from "@/app/api/useCases/backofficeProposal/BackofficeProposalUseCase"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"

const VALID_STATUSES = new Set(["active", "accepted", "expired", "revoked"] as const)
type ProposalStatusParam = "active" | "accepted" | "expired" | "revoked"

export async function GET(request: NextRequest) {
  await connection()

  try {
    const result = await getBackofficeAccess(request)
    if (result.error) {
      return NextResponse.json(result.error, { status: result.status })
    }

    const { searchParams } = new URL(request.url)
    const leadId = searchParams.get("leadId")?.trim() || undefined
    const search = searchParams.get("search")?.trim() || undefined
    const rawStatus = searchParams.get("status")?.trim()
    const status =
      rawStatus && VALID_STATUSES.has(rawStatus as ProposalStatusParam)
        ? (rawStatus as ProposalStatusParam)
        : undefined

    const output = await backofficeProposalUseCase.listProposals({ leadId, status, search })
    return NextResponse.json(output, { status: output.isValid ? 200 : 400 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[BackofficeProposalsRoute][GET]", error)
    return NextResponse.json(new Output(false, [], ["Erro interno"], null), { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const result = await getBackofficeAccess(request)
    if (result.error) {
      return NextResponse.json(result.error, { status: result.status })
    }
    const denied = requireManagerAccess(result.access)
    if (denied) return denied

    const body = await request.json().catch(() => null)
    if (!body || typeof body !== "object") {
      return NextResponse.json(new Output(false, [], ["Payload inválido"], null), { status: 400 })
    }

    const output = await backofficeProposalUseCase.createProposal(result.access.profileId, body)
    return NextResponse.json(output, { status: output.isValid ? 201 : 400 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[BackofficeProposalsRoute][POST]", error)
    return NextResponse.json(new Output(false, [], ["Erro interno"], null), { status: 500 })
  }
}
