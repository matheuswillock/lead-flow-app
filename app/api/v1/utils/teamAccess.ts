import type { NextRequest } from "next/server";
import { cache } from "react";
import { UserFunction, UserRole } from "@prisma/client";
import { prisma } from "@/app/api/infra/data/prisma";
import { Output } from "@/lib/output";
import { isManagerLikeRole } from "@/lib/roles";
import { resolveTimezone } from "@/lib/dates";
import { ACCOUNT_MASTER_BANNED_MESSAGE } from "@/lib/account/isAccountMasterBanned";
import { accountAccessDecisionUseCase } from "@/app/api/useCases/accountAccessDecision/AccountAccessDecisionUseCase";
import { backofficeSupportAccessUseCase } from "@/app/api/useCases/backofficeSupport/BackofficeSupportAccessUseCase";
import type { AccountAccessDecision } from "@/app/api/shared/accountAccessDecision/types";

export type TeamAccess = {
  supabaseId: string;
  teamId: string;
  profileId: string;
  profileEmail: string | null;
  profileName: string | null;
  isMaster: boolean;
  managerId: string;
  canCreateAccountUsers: boolean;
  canManageAccountTeams: boolean;
  canTransferAccountLeads: boolean;
  canViewAllTeams: boolean;
  canManageTeamWhatsApp?: boolean;
  userTimezone: string;
  accountAccessDecision?: AccountAccessDecision;
  accountAccessMode?: "full" | "read_only";
  /** Equipe Corretor Studio na conta de um cliente (Manager do backoffice, sem ser membro). */
  isSupportAccess?: boolean;
  teamMember: {
    role: UserRole;
    functions: UserFunction[];
  };
};

export type TeamAccessOptions = {
  /** Rotas que precisam gravar mesmo com a conta em somente leitura (ex.: preferências de notificação). */
  allowReadOnlyWrites?: boolean;
};

export type TeamAccessResult =
  | { access: TeamAccess; error?: never; status?: never }
  | { access?: never; error: Output; status: number };

const READ_ONLY_WRITE_BLOCK_MESSAGE =
  "A conta está em modo somente leitura até a regularização do pagamento.";
const READ_ONLY_SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function isReadOnlyWriteBlocked(request: NextRequest, options: TeamAccessOptions): boolean {
  return !options.allowReadOnlyWrites && !READ_ONLY_SAFE_METHODS.has(request.method.toUpperCase());
}

const resolveProfileForTeamAccess = cache(async (supabaseId: string) => {
  return prisma.profile.findUnique({
    where: { supabaseId },
    select: {
      id: true,
      email: true,
      fullName: true,
      activeTeamId: true,
      isMaster: true,
      managerId: true,
      timezone: true,
      deletedAt: true,
    },
  });
});

const resolveTeamMembershipForAccess = cache(async (teamId: string, profileId: string) => {
  return prisma.teamMember.findFirst({
    where: {
      teamId,
      profileId,
      team: { deletedAt: null },
    },
    select: {
      role: true,
      functions: true,
      canCreateAccountUsers: true,
      canManageAccountTeams: true,
      canTransferAccountLeads: true,
      canViewAllTeams: true,
      canManageTeamWhatsApp: true,
      team: {
        select: {
          masterId: true,
          deletedAt: true,
          master: {
            select: {
              sponsorMasterId: true,
            },
          },
        },
      },
    },
  });
});

const resolveTeamForSponsorAccess = cache(async (teamId: string) => {
  return prisma.team.findFirst({
    where: { id: teamId, deletedAt: null },
    select: {
      masterId: true,
      deletedAt: true,
      master: {
        select: {
          sponsorMasterId: true,
        },
      },
    },
  });
});

async function resolveTeamAccountAccess(
  profileId: string,
  teamId: string,
  blockReadOnlyWrites: boolean,
): Promise<{
  decision: AccountAccessDecision | null;
  denied: TeamAccessResult | null;
}> {
  const output = await accountAccessDecisionUseCase.execute({ profileId, teamId });
  const decision = output.result as AccountAccessDecision | null;
  if (output.isValid && decision && decision.state !== "restricted") {
    // Falha fechado: em somente leitura toda mutação é negada aqui, na borda central,
    // sem depender de cada rota lembrar de chamar isTeamWriteBlockedByBilling.
    if (decision.state === "read_only" && blockReadOnlyWrites) {
      return {
        decision,
        denied: { error: new Output(false, [], [READ_ONLY_WRITE_BLOCK_MESSAGE], null), status: 403 },
      };
    }
    return { decision, denied: null };
  }

  const message = decision?.state === "restricted" && decision.reason === "banned"
    ? ACCOUNT_MASTER_BANNED_MESSAGE
    : decision?.state === "restricted" && decision.isBillingOwner
      ? "O acesso desta conta está pausado. Entre em contato com o time de assinaturas."
      : "O acesso desta conta está pausado. Avise o administrador desta conta para que ele entre em contato com o time de assinaturas.";

  return {
    decision,
    denied: {
      error: new Output(false, [], [message], null),
      status: 403,
    },
  };
}

export async function getTeamAccess(
  request: NextRequest,
  options: TeamAccessOptions = {},
): Promise<TeamAccessResult> {
  const blockReadOnlyWrites = isReadOnlyWriteBlocked(request, options);
  const supabaseId = request.headers.get("x-supabase-user-id");
  if (!supabaseId) {
    return {
      error: new Output(false, [], ["ID do usuário é obrigatório"], null),
      status: 401,
    };
  }

  const profile = await resolveProfileForTeamAccess(supabaseId);

  if (!profile) {
    return {
      error: new Output(false, [], ["Perfil não encontrado"], null),
      status: 404,
    };
  }

  if (profile.deletedAt) {
    return {
      error: new Output(false, [], ["Conta desativada"], null),
      status: 403,
    };
  }

  const url = new URL(request.url);
  const teamId =
    request.headers.get("x-team-id") ||
    url.searchParams.get("teamId") ||
    profile.activeTeamId;

  if (!teamId) {
    return {
      error: new Output(false, [], ["teamId é obrigatório"], null),
      status: 400,
    };
  }

  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!UUID_RE.test(teamId)) {
    return {
      error: new Output(false, [], ["teamId inválido"], null),
      status: 400,
    };
  }

  const teamMember = await resolveTeamMembershipForAccess(teamId, profile.id);

  if (!teamMember) {
    const teamForSponsor = await resolveTeamForSponsorAccess(teamId);
    const sponsorMasterId = teamForSponsor?.master.sponsorMasterId;
    if (teamForSponsor && sponsorMasterId !== profile.id) {
      // Manager do backoffice: entra por permissão (sem linha de membro, então não
      // aparece em nenhuma lista do cliente) e não fica sujeito ao bloqueio de cobrança.
      if (await backofficeSupportAccessUseCase.isSupportManager(profile.id)) {
        return {
          access: {
            supabaseId,
            teamId,
            profileId: profile.id,
            profileEmail: profile.email,
            profileName: profile.fullName,
            isMaster: false,
            managerId: teamForSponsor.masterId,
            canCreateAccountUsers: true,
            canManageAccountTeams: true,
            canTransferAccountLeads: true,
            canViewAllTeams: true,
            userTimezone: resolveTimezone(profile.timezone),
            accountAccessDecision: { state: "allowed" },
            accountAccessMode: "full",
            isSupportAccess: true,
            teamMember: {
              role: "backoffice" as UserRole,
              functions: [] as UserFunction[],
            },
          },
        };
      }
    }

    if (!teamForSponsor || sponsorMasterId !== profile.id) {
      return {
        error: new Output(false, [], ["Acesso negado para este time"], null),
        status: 403,
      };
    }

    const accountMasterId = teamForSponsor.masterId;
    const accountAccess = await resolveTeamAccountAccess(profile.id, teamId, blockReadOnlyWrites);
    if (accountAccess.denied) {
      return accountAccess.denied;
    }

    return {
      access: {
        supabaseId,
        teamId,
        profileId: profile.id,
        profileEmail: profile.email,
        profileName: profile.fullName,
        isMaster: false,
        managerId: accountMasterId,
        canCreateAccountUsers: false,
        canManageAccountTeams: true,
        canTransferAccountLeads: false,
        canViewAllTeams: false,
        canManageTeamWhatsApp: false,
        userTimezone: resolveTimezone(profile.timezone),
        accountAccessDecision: accountAccess.decision ?? undefined,
        accountAccessMode: accountAccess.decision?.state === "read_only" ? "read_only" : "full",
        teamMember: {
          role: "backoffice" as UserRole,
          functions: [] as UserFunction[],
        },
      },
    };
  }

  const accountMasterId = teamMember.team.masterId;
  const accountAccess = await resolveTeamAccountAccess(profile.id, teamId, blockReadOnlyWrites);
  if (accountAccess.denied) {
    return accountAccess.denied;
  }

  const resolvedCanViewAllTeams =
    (teamMember.role === "manager" || teamMember.role === "backoffice") &&
    teamMember.canViewAllTeams === true;

  return {
    access: {
      supabaseId,
      teamId,
      profileId: profile.id,
      profileEmail: profile.email,
      profileName: profile.fullName,
      isMaster: accountMasterId === profile.id,
      managerId: accountMasterId,
      canCreateAccountUsers:
        teamMember.role === "manager" && teamMember.canCreateAccountUsers === true,
      canManageAccountTeams:
        teamMember.role === "manager" && teamMember.canManageAccountTeams === true,
      canTransferAccountLeads:
        (teamMember.role === "manager" || teamMember.role === "backoffice") &&
        teamMember.canTransferAccountLeads === true,
      canViewAllTeams: resolvedCanViewAllTeams,
      canManageTeamWhatsApp:
        accountMasterId === profile.id ||
        (teamMember.role === "manager" && teamMember.canManageTeamWhatsApp === true),
      userTimezone: resolveTimezone(profile.timezone),
      accountAccessDecision: accountAccess.decision ?? undefined,
      accountAccessMode: accountAccess.decision?.state === "read_only" ? "read_only" : "full",
      teamMember,
    },
  };
}

export function isManagerOrMaster(access: TeamAccess): boolean {
  return access.isMaster || isManagerLikeRole(access.teamMember.role);
}

export function hasLeadAccess(teamMember: { role: UserRole; functions: UserFunction[] }) {
  if (isManagerLikeRole(teamMember.role)) {
    return true;
  }

  return teamMember.functions?.includes("SDR");
}

export function hasLeadActivityAccess(teamMember: { role: UserRole; functions: UserFunction[] }) {
  if (isManagerLikeRole(teamMember.role)) {
    return true;
  }

  return teamMember.functions?.includes("SDR") || teamMember.functions?.includes("CLOSER");
}

export function hasDelegatedUserCreationAccess(access: TeamAccess) {
  return access.isMaster || access.canCreateAccountUsers;
}

export function hasDelegatedTeamManagementAccess(access: TeamAccess) {
  return access.isMaster || access.canManageAccountTeams;
}

export function hasDelegatedLeadTransferAccess(access: TeamAccess) {
  return access.isMaster || access.canTransferAccountLeads;
}

export function isTeamWriteBlockedByBilling(access: TeamAccess): boolean {
  return access.accountAccessMode === "read_only";
}

export function getBillingWriteBlockMessage(access: TeamAccess): string | null {
  return isTeamWriteBlockedByBilling(access)
    ? READ_ONLY_WRITE_BLOCK_MESSAGE
    : null;
}
