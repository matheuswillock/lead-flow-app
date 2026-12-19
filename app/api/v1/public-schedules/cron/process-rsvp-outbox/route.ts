import { scheduleShareUseCase } from "@/app/api/useCases/scheduleShare/ScheduleShareComposition";
import { withCronAudit } from "@/app/api/lib/cron/withCronAudit";
import { getDefaultCronSlackCallback } from "@/app/api/lib/cron/cronSlackCallback";
import { Output } from "@/lib/output";
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted";
import { NextRequest, NextResponse, connection } from "next/server";

export const maxDuration = 60;

export async function GET(request: NextRequest) {
  await connection();
  try {
    const cronSecret = process.env.CRON_SECRET;
    if (!cronSecret || request.headers.get("authorization") !== `Bearer ${cronSecret}`) {
      return NextResponse.json(new Output(false, [], ["Não autorizado"], null), { status: 401 });
    }

    const result = await withCronAudit(
      {
        cronKey: "public-schedule-rsvp-outbox",
        cronPath: "/api/v1/public-schedules/cron/process-rsvp-outbox",
      },
      () => scheduleShareUseCase.processPendingRsvpEvents(),
      { onFailure: getDefaultCronSlackCallback() },
    );
    return NextResponse.json(result, { status: result.isValid ? 200 : 500 });
  } catch (error) {
    rethrowIfPrerenderInterrupted(error);
    console.error("[PublicScheduleRsvpOutboxCronRoute][GET]", error);
    return NextResponse.json(new Output(false, [], ["Erro ao processar o outbox de RSVP."], null), { status: 500 });
  }
}
