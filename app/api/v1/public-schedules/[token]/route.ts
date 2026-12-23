import { scheduleShareUseCase } from "@/app/api/useCases/scheduleShare/ScheduleShareComposition";
import { Output } from "@/lib/output";
import { NextRequest, NextResponse, connection } from "next/server";
import { rethrowIfPrerenderInterrupted } from '@/lib/http/rethrow-if-prerender-interrupted';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  await connection();

  try {
    const { token } = await params;
    const output = await scheduleShareUseCase.getPublicShare(token);
    return NextResponse.json(output, { status: output.isValid ? 200 : 404 });
  } catch (error) {
    rethrowIfPrerenderInterrupted(error);
    console.error("[PublicScheduleShareApiRoute][GET]", error);
    return NextResponse.json(new Output(false, [], ["Erro interno do servidor."], null), { status: 500 });
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> },
) {
  await connection();

  try {
    const { token } = await params;
    const body = await request.json().catch(() => null);
    const output = await scheduleShareUseCase.recordPublicInteraction({
      token,
      eventType: body?.eventType,
      idempotencyKey: request.headers.get("Idempotency-Key") ?? "",
    });
    return NextResponse.json(output, { status: output.isValid ? 202 : 400 });
  } catch (error) {
    rethrowIfPrerenderInterrupted(error);
    console.error("[PublicScheduleShareApiRoute][POST]", error);
    return NextResponse.json(new Output(false, [], ["Erro interno do servidor."], null), { status: 500 });
  }
}
