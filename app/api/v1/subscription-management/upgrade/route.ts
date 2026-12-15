import { NextRequest, NextResponse } from "next/server";
import { Output } from "@/lib/output";
import { subscriptionCycleUpgradeUseCase } from "@/app/api/useCases/subscriptionCycleUpgrade/subscriptionCycleUpgradeComposition";
import { requireSubscriptionManagementAccess } from "../requireSubscriptionManagementAccess";

/** Falhas de negócio do upgrade: o `result` do Output diz o motivo, a rota escolhe o status. */
function statusFor(output: Output): number {
  if (output.isValid) return 200;
  if (output.result === "forbidden") return 403;
  if (output.result === "unavailable") return 422;
  return 500;
}

/** Opções de upgrade de prazo do master (só prazos mais longos que o atual). */
export async function GET(request: NextRequest) {
  const denied = await requireSubscriptionManagementAccess(request, "read");
  if (denied) return denied;

  const supabaseId = request.headers.get("x-supabase-user-id")!;
  const output = await subscriptionCycleUpgradeUseCase.getOptions(supabaseId);
  return NextResponse.json(output, { status: statusFor(output) });
}

/** Cria a cobrança do upgrade. Só o master; o valor é recalculado no servidor a partir do prazo. */
export async function POST(request: NextRequest) {
  const denied = await requireSubscriptionManagementAccess(request, "write");
  if (denied) return denied;

  const body = (await request.json().catch(() => null)) as { cycle?: unknown } | null;
  if (typeof body?.cycle !== "string" || body.cycle.length === 0) {
    return NextResponse.json(new Output(false, [], ["Informe o prazo do upgrade"], null), { status: 422 });
  }

  const supabaseId = request.headers.get("x-supabase-user-id")!;
  const output = await subscriptionCycleUpgradeUseCase.createUpgrade({ supabaseId, cycle: body.cycle });
  return NextResponse.json(output, { status: statusFor(output) });
}
