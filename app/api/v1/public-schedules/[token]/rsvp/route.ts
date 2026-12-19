import { scheduleShareUseCase } from "@/app/api/useCases/scheduleShare/ScheduleShareComposition";
import { Output } from "@/lib/output";
import { NextRequest, NextResponse, connection } from "next/server";
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> },
) {
  await connection();

  try {
    const { token } = await params;
    const body = await request.json().catch(() => null);
    const output = await scheduleShareUseCase.recordPublicRsvp({
      token,
      response: body?.response,
      idempotencyKey: request.headers.get("Idempotency-Key") ?? "",
    });
    return NextResponse.json(output, { status: output.isValid ? 202 : 400 });
  } catch (error) {
    rethrowIfPrerenderInterrupted(error);
    console.error("[PublicScheduleRsvpRoute][POST]", error);
    return NextResponse.json(new Output(false, [], ["Erro interno do servidor."], null), { status: 500 });
  }
}
