import { NextRequest, NextResponse, connection } from "next/server";
import { RegisterNewUserProfile } from "@/app/api/useCases/profiles/ProfileUseCase";
import { validateUpdateProfileRequest } from "../DTO/requestToUpdateProfile";
import { Output } from "@/lib/output";
import { assertProfileOwnership } from "@/app/api/v1/profiles/utils/assertProfileOwnership";
import { rethrowIfPrerenderInterrupted } from '@/lib/http/rethrow-if-prerender-interrupted';
import {
  accountDeletionUseCase,
} from "@/app/api/useCases/accountDeletion/accountDeletionComposition";
import type { AccountDeletionFailure } from "@/app/api/useCases/accountDeletion/AccountDeletionUseCase";

const profileUseCase = new RegisterNewUserProfile();

/**
 * GET /api/v1/profiles/[supabaseId]
 * Busca os dados do profile por supabaseId
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ supabaseId: string }> }
) {
  await connection();

  try {
    const { supabaseId } = await params;

    if (!supabaseId) {
      const output = new Output(false, [], ["Supabase ID is required"], null);
      return NextResponse.json(output, { status: 400 });
    }

    const access = await assertProfileOwnership(request, supabaseId);
    if (access.error) {
      return NextResponse.json(access.error, { status: access.status });
    }

    const result = await profileUseCase.getProfileBySupabaseId(supabaseId);

    if (!result.isValid) {
      return NextResponse.json(result, { 
        status: result.errorMessages.includes("Profile not found") ? 404 : 400 
      });
    }

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    rethrowIfPrerenderInterrupted(error);
    console.error("Error in GET /api/v1/profiles/[supabaseId]:", error);
    const output = new Output(false, [], ["Internal server error"], null);
    return NextResponse.json(output, { status: 500 });
  }
}

/**
 * PUT /api/v1/profiles/[supabaseId]
 * Atualiza os dados do profile
 */
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ supabaseId: string }> }
) {
  let supabaseId = '';
  const forwardedFor = request.headers.get('x-forwarded-for');
  const realIp = request.headers.get('x-real-ip');
  const ip = forwardedFor?.split(',')[0]?.trim() || realIp || 'unknown';
  const userAgent = request.headers.get('user-agent') || 'unknown';
  const originScreen = request.headers.get('x-origin-screen') || 'unknown';
  const requestedAt = new Date().toISOString();

  try {
    supabaseId = (await params).supabaseId;

    if (!supabaseId) {
      const output = new Output(false, [], ["Supabase ID is required"], null);
      return NextResponse.json(output, { status: 400 });
    }

    const access = await assertProfileOwnership(request, supabaseId);
    if (access.error) {
      return NextResponse.json(access.error, { status: access.status });
    }

    const body = await request.json();

    let updateData;
    try {
      updateData = validateUpdateProfileRequest(body);
    } catch (validationError) {
      const output = new Output(false, [], [(validationError as Error).message], null);
      return NextResponse.json(output, { status: 400 });
    }

    if (updateData.email) {
      console.info('📧 [Change Email] Solicitação de alteração de e-mail', {
        requestUserId: supabaseId,
        originScreen,
        path: 'PUT /api/v1/profiles/[supabaseId]',
        ip,
        userAgent,
        requestedAt,
      });
    }

    const result = await profileUseCase.updateProfile(supabaseId, updateData);

    if (!result.isValid) {
      return NextResponse.json(result, {
        status: result.errorMessages.includes("Profile not found") ? 404 : 400
      });
    }

    if (updateData.email) {
      console.info('✅ [Change Email] E-mail alterado com sucesso', {
        requestUserId: supabaseId,
        originScreen,
        path: 'PUT /api/v1/profiles/[supabaseId]',
        ip,
        userAgent,
        requestedAt,
      });
    }

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    rethrowIfPrerenderInterrupted(error);
    console.error("Error in PUT /api/v1/profiles/[supabaseId]:", error);
    const output = new Output(false, [], ["Internal server error"], null);
    return NextResponse.json(output, { status: 500 });
  }
}

/**
 * DELETE /api/v1/profiles/[supabaseId]
 * Exclui a própria conta. A regra fica em AccountDeletionUseCase (senha, assinaturas, leads na lixeira e
 * login removido na mesma transação); esta rota só traduz o resultado em HTTP.
 */
const ACCOUNT_DELETION_FAILURE_STATUS: Record<AccountDeletionFailure, number> = {
  invalid_request: 400,
  missing_password: 400,
  not_found: 404,
  invalid_password: 401,
  server_config: 500,
  subscription_cancel_failed: 502,
  auth_removal_failed: 500,
  persistence_failed: 500,
};

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ supabaseId: string }> }
) {
  try {
    const { supabaseId } = await params;
    const body = await request.json();

    console.info('🗑️ [DELETE Profile] Iniciando deleção de conta:', { supabaseId });

    const output = await accountDeletionUseCase.deleteAccount({ supabaseId, password: body?.password });
    if (output.isValid) {
      return NextResponse.json(output, { status: 200 });
    }
    const code = (output.result as { code?: AccountDeletionFailure } | null)?.code;
    return NextResponse.json(output, { status: code ? ACCOUNT_DELETION_FAILURE_STATUS[code] : 500 });
  } catch (error: any) {
    rethrowIfPrerenderInterrupted(error);
    console.error("Error in DELETE /api/v1/profiles/[supabaseId]:", error);
    const output = new Output(false, [], ["Erro inesperado ao processar solicitação"], null);
    return NextResponse.json(output, { status: 500 });
  }
}
