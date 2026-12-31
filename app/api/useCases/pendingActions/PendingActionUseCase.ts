import { pendingActionRepository } from "@/app/api/infra/data/repositories/pendingAction/PendingActionRepository";
import type { ApplicablePendingAction } from "@/app/api/infra/data/repositories/pendingAction/IPendingActionRepository";
import { Output } from "@/lib/output";
import { createSupabaseAdmin } from "@/lib/supabase/server";
import { getFullUrl } from "@/lib/utils/app-url";
import { buildSetPasswordEmailAuthLink } from "@/lib/supabase/email-auth-link";
import { getEmailService } from "@/lib/services/EmailService";
import { createAsaasClient, type AsaasAccountId } from "@/lib/asaas";
import { incrementalBillingService } from "@/app/api/services/billing/IncrementalBillingService";
import { subscriptionCreditService } from "@/app/api/services/billing/SubscriptionCreditService";
import type { BillingOwnerProfile } from "@/app/api/services/billing/IIncrementalBillingService";
import { memberProBillingUseCase } from "@/app/api/useCases/billing/MemberProBillingUseCase";
import type { Prisma, UserFunction, UserRole } from "@prisma/client";
import { buildAddedToTeamEmail } from "@/lib/emails/buildAddedToTeamEmail";
import { getAppUrl } from "@/lib/utils/app-url";
import { CYCLE_UPGRADE_QUOTE_TTL_MS, isCycleUpgrade, isKnownCycle } from "@/app/api/shared/billing/cycleUpgrade";
import { normalizeRenewalCycle } from "@/lib/payment-provider/renewal-cycle";
import { resolveTeamColor, resolveTeamIcon } from "@/lib/teams/team-appearance";
import { addMonths } from "@/app/api/shared/billing/renewalQuote";
import { createLegacyAsaasRenewalCutover } from "@/app/api/useCases/providerRenewal/legacyAsaasCutoverComposition";

export type ExternalPaymentMetadata = {
  reference: string;
  proofUrl: string | null;
  additionalProofUrls?: string[];
  operatorId: string;
  paidAt: string;
};

type ApplyPendingActionOptions = {
  skipSubscriptionSync?: boolean;
  paymentStatus?: string;
  waivedReason?: string;
  externalPayment?: ExternalPaymentMetadata;
};

function buildAppliedPayload(
  payload: Record<string, any>,
  applyOptions?: {
    paymentStatus?: string;
    waivedReason?: string;
    externalPayment?: ExternalPaymentMetadata;
  }
): Record<string, any> {
  return {
    ...payload,
    paymentStatus: applyOptions?.paymentStatus ?? "CONFIRMED",
    ...(applyOptions?.waivedReason
      ? {
          waivedReason: applyOptions.waivedReason,
          waivedAt: new Date().toISOString(),
        }
      : {}),
    ...(applyOptions?.externalPayment
      ? {
          externalPayment: applyOptions.externalPayment,
        }
      : {}),
  };
}

type ResolvedPendingAction = ApplicablePendingAction;
type PendingActionPayload = Record<string, any>;
type CreatedPendingUser = {
  profileId: string;
  email: string;
  name: string;
  role: string;
};
type AppliedPendingActionResult = {
  teamId: string;
  createdUser?: CreatedPendingUser;
};

const toBillingOwnerProfile = (action: ResolvedPendingAction): BillingOwnerProfile => ({
  id: action.master.id,
  fullName: action.master.fullName,
  email: action.master.email,
  cpfCnpj: action.master.cpfCnpj,
  phone: action.master.phone,
  postalCode: action.master.postalCode,
  address: action.master.address,
  addressNumber: action.master.addressNumber,
  neighborhood: action.master.neighborhood,
  complement: action.master.complement,
  asaasCustomerId: action.master.asaasCustomerId,
  asaasCustomerAccount: action.master.asaasCustomerAccount,
  asaasSubscriptionId: action.master.asaasSubscriptionId,
  asaasSubscriptionAccount: action.master.asaasSubscriptionAccount,
  subscriptionStatus: action.master.subscriptionStatus,
  subscriptionNextDueDate: action.master.subscriptionNextDueDate,
  subscriptionCycle: action.master.subscriptionCycle,
  hasPermanentSubscription: action.master.hasPermanentSubscription,
  hasUnlimitedUsers: action.master.hasUnlimitedUsers,
  timezone: action.master.timezone,
});

export class PendingActionUseCase {
  // account: conta Asaas do evento (achado cursor[bot], PR #1137, round 10)
  // — checkoutSessionId colide entre contas igual paymentId (C33); sem
  // filtrar aqui, uma colisão aplicaria a action da conta ERRADA.
  async applyPendingActionByCheckout(
    checkoutId: string,
    account: AsaasAccountId,
    paymentId?: string
  ): Promise<Output> {
    const action = await pendingActionRepository.findApplicableByCheckoutId(checkoutId, account);
    if (!action) {
      return new Output(false, [], ["Ação pendente não encontrada"], null);
    }

    return this.applyResolvedPendingAction(action, paymentId);
  }

  async applyPendingActionById(id: string): Promise<Output> {
    const action = await pendingActionRepository.findApplicableById(id);
    if (!action) {
      return new Output(false, [], ["Ação pendente não encontrada"], null);
    }

    return this.applyResolvedPendingAction(action);
  }

  /**
   * Aplica uma PendingAction após baixa manual externa no backoffice.
   * Nunca reutiliza o mecanismo de waive (WAIVED).
   */
  async applyPendingActionByExternalPayment(
    pendingActionId: string,
    externalPayment: ExternalPaymentMetadata
  ): Promise<Output> {
    const action = await pendingActionRepository.findApplicableById(pendingActionId);
    if (!action) {
      return new Output(false, [], ["Ação pendente não encontrada"], null);
    }

    if (action.status === "applied") {
      return new Output(false, [], ["Esta fatura já foi paga ou aplicada"], null);
    }

    if (action.status !== "pending") {
      return new Output(false, [], ["Apenas faturas pendentes podem ser marcadas como pagas externamente"], null);
    }

    return this.applyResolvedPendingAction(action, undefined, {
      paymentStatus: "EXTERNAL",
      externalPayment,
    });
  }

  // account: conta Asaas de onde o evento se origina (E3 de
  // [[40 — Checkout, Adesões e Add-ons — Backend]]) — propagada pelo chamador
  // (webhook, rota de confirmação), nunca lida do transporte global.
  async applyPendingActionByPaymentId(paymentId: string, account: AsaasAccountId): Promise<Output> {
    // Achado Codex (PR #1137, P1): filtrado por conta na própria query — um
    // paymentId colidindo entre as duas contas Asaas (C33) nunca chega a
    // ser lido aqui. account é a conta PERSISTIDA no instante em que o
    // paymentId nasceu (asaasAccount da linha), não o master atual (que
    // pode ter migrado de conta depois, E4).
    let action = await pendingActionRepository.findApplicableByPaymentId(paymentId, account);

    if (!action) {
      try {
        const client = createAsaasClient(account);
        const payment = await client.request(`${client.endpoints.payments}/${paymentId}`, {
          method: "GET",
        });
        const externalReference = payment?.externalReference as string | undefined;

        if (externalReference?.startsWith("pending-action-")) {
          const actionId = externalReference.replace("pending-action-", "");
          action = await pendingActionRepository.findApplicableById(actionId);

          if (action && !action.paymentId) {
            // Achado Codex (PR #1137, P1): persiste a conta do EVENTO (onde
            // acabamos de confirmar que este paymentId existe de fato) —
            // não deriva de action.master.asaasCustomerAccount depois, que
            // pode ter migrado (E4).
            await pendingActionRepository.updatePaymentId(action.id, paymentId, account);
            action = { ...action, paymentId, asaasAccount: account };
          }
        }
      } catch (error) {
        console.warn("[PendingActionUseCase] Erro ao buscar payment no Asaas:", error);
      }
    }

    if (!action) {
      return new Output(false, [], ["Ação pendente não encontrada"], null);
    }

    return this.applyResolvedPendingAction(action, paymentId);
  }


  /**
   * Aplica PendingAction add_user sem cobrança incremental.
   * Cancela cobrança Asaas aberta (se houver), nunca sincroniza targetRecurringTotal do payload
   * e, para Member PRO ativo, sincroniza uso via syncUsageToSubscription.
   */
  async forceApplyPendingActionWithoutCharge(
    pendingActionId: string,
    options: { reason: string }
  ): Promise<Output> {
    const action = await pendingActionRepository.findApplicableById(pendingActionId);
    if (!action) {
      return new Output(false, [], ["Ação pendente não encontrada"], null);
    }

    if (action.status === "applied") {
      return new Output(true, ["Ação já aplicada"], [], action);
    }

    if (action.status !== "pending") {
      return new Output(false, [], [`Ação não está pendente (status=${action.status})`], null);
    }

    if (action.actionType !== "add_user") {
      return new Output(
        false,
        [],
        [`Tipo de ação não suportado no backfill sem cobrança: ${action.actionType}`],
        null
      );
    }

    // paymentId de provedor (`provider-<id>`) não existe no Asaas: consultar lá daria 404 e o fail-open abaixo aplicaria sem cobrança verificada.
    if (action.provider) {
      return new Output(
        false,
        [],
        ["Cobrança do provedor de pagamento não pode ser dispensada por este fluxo"],
        null
      );
    }

    const bypass = await memberProBillingUseCase.shouldBypassIncrementalCharge(action.masterId);
    if (!bypass) {
      return new Output(
        false,
        [],
        ["Master não elegível a bypass de cobrança (sem usuários ilimitados / Member PRO ativo)"],
        null
      );
    }

    if (action.paymentId) {
      // Achado Codex (PR #1137, P1): action.asaasAccount é a conta
      // PERSISTIDA no instante em que a cobrança nasceu — nunca
      // action.master.asaasCustomerAccount, que pode ter migrado desde
      // então (E4, checkout de operador muda a conta do master). Deduzir
      // pela conta atual do master arriscava, numa colisão C33, tratar o
      // GET de um pay_ de OUTRA conta como se fosse este. Com a conta
      // persistida não há mais "primeira tentativa, tenta a outra se
      // errar" — só ficou a exceção legítima: 404 na conta certa (payment
      // pode ter sido cancelado/expirado do lado do Asaas) trata como já
      // cancelado (fail-open), não tenta adivinhar em outra conta.
      const account: AsaasAccountId = action.asaasAccount ?? "primary";

      let payment: { status?: string } | null = null;

      try {
        const client = createAsaasClient(account);
        payment = await client.request(`${client.endpoints.payments}/${action.paymentId}`, {
          method: "GET",
        });
      } catch (error) {
        const statusCode = (error as { statusCode?: number } | null)?.statusCode;
        if (statusCode !== 404) {
          console.error(
            `[PendingActionUseCase][forceApplyPendingActionWithoutCharge][GET][${account}] paymentId=${action.paymentId}:`,
            error
          );
          return new Output(
            false,
            [],
            ["Não foi possível verificar a cobrança Asaas aberta antes de dispensar"],
            null
          );
        }
        // 404 na conta correta: trata como já cancelada e segue a dispensa
        // (fail-open) em vez de travar a ação para sempre.
        console.error(
          `[PendingActionUseCase][forceApplyPendingActionWithoutCharge] Cobrança Asaas ${action.paymentId} não encontrada na conta ${account} — tratando como já cancelada`
        );
      }

      if (payment) {
        const paymentStatus = String(payment?.status ?? "PENDING");
        const paidStatuses = new Set(["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH"]);
        if (paidStatuses.has(paymentStatus)) {
          return new Output(
            false,
            [],
            [
              `Cobrança Asaas ${action.paymentId} já está paga (${paymentStatus}); não é possível dispensar`,
            ],
            null
          );
        }

        const cancelableStatuses = new Set(["PENDING", "AWAITING_RISK_ANALYSIS", "OVERDUE"]);
        if (cancelableStatuses.has(paymentStatus)) {
          try {
            const client = createAsaasClient(account);
            await client.request(`${client.endpoints.payments}/${action.paymentId}`, {
              method: "DELETE",
            });
            console.info(
              `[PendingActionUseCase][forceApplyPendingActionWithoutCharge] Cobrança Asaas cancelada paymentId=${action.paymentId} status=${paymentStatus} account=${account}`
            );
          } catch (error) {
            console.error(
              `[PendingActionUseCase][forceApplyPendingActionWithoutCharge] Falha ao cancelar cobrança Asaas ${action.paymentId}:`,
              error
            );
            return new Output(
              false,
              [],
              ["Não foi possível cancelar a cobrança Asaas aberta antes de dispensar"],
              null
            );
          }
        }
      }

      await pendingActionRepository.clearPaymentId(action.id);
      action.paymentId = null;
    }

    console.info(
      `[PendingActionUseCase][forceApplyPendingActionWithoutCharge] Aplicando ${pendingActionId} reason=${options.reason}`
    );

    // Nunca aplica targetRecurringTotal do payload (evita subir mensalidade no waive).
    const result = await this.applyResolvedPendingAction(action, undefined, {
      skipSubscriptionSync: true,
      paymentStatus: "WAIVED",
      waivedReason: options.reason,
    });

    if (result.isValid) {
      const memberProContext = await memberProBillingUseCase.getMemberProContext(action.masterId);
      if (memberProContext.isActive) {
        await memberProBillingUseCase.syncUsageToSubscription(action.masterId, "add_user");
      }
    }

    return result;
  }

  private async applyResolvedPendingAction(
    action: ResolvedPendingAction,
    paymentId?: string,
    options?: ApplyPendingActionOptions
  ): Promise<Output> {
    if (action.status === "applied") {
      return new Output(true, ["Ação já aplicada"], [], action);
    }

    if (action.status === "canceled") {
      return new Output(false, [], ["Ação cancelada"], null);
    }

    const paymentStatus = options?.paymentStatus ?? "CONFIRMED";

    try {
      const appliedResult = await pendingActionRepository.runInTransaction(async (tx) => {
        if (action.actionType === "create_team") {
          return this.applyCreateTeam(tx, action, paymentId, options);
        }

        if (action.actionType === "add_member") {
          return this.applyAddMember(tx, action, paymentId, options);
        }

        if (action.actionType === "add_user") {
          return this.applyAddUser(tx, action, paymentId, {
            paymentStatus,
            waivedReason: options?.waivedReason,
            externalPayment: options?.externalPayment,
          });
        }

        if (action.actionType === "transfer_team") {
          return this.applyTransferTeam(tx, action, paymentId, options);
        }

        if (action.actionType === "update_subscription_credits") {
          return this.applyUpdateSubscriptionCredits(tx, action, paymentId, options);
        }

        if (action.actionType === "upgrade_subscription_cycle") {
          return this.applyUpgradeSubscriptionCycle(tx, action, paymentId, options);
        }

        throw new Error(`Tipo de ação não suportado: ${action.actionType}`);
      });

      if (action.actionType === "upgrade_subscription_cycle") {
        await this.cutOverLegacyAsaas(action);
      }

      if (appliedResult.createdUser) {
        await this.sendInviteForCreatedUser(action, appliedResult.createdUser);
        const { autoProvisionDialerSeatSafe } = await import(
          "@/app/api/useCases/dialer/autoProvisionDialerSeatSafe"
        );
        await autoProvisionDialerSeatSafe({
          teamId: appliedResult.teamId,
          profileId: appliedResult.createdUser.profileId,
          reason: action.actionType,
          actorProfileId: action.masterId,
        });
      }

      if (action.actionType === "add_member") {
        await this.sendAddedToTeamEmailForMember(action);
        const memberProfileId = (action.payload as PendingActionPayload)?.profileId as
          | string
          | undefined;
        if (memberProfileId) {
          const { autoProvisionDialerSeatSafe } = await import(
            "@/app/api/useCases/dialer/autoProvisionDialerSeatSafe"
          );
          await autoProvisionDialerSeatSafe({
            teamId: appliedResult.teamId,
            profileId: memberProfileId,
            reason: action.actionType,
            actorProfileId: action.masterId,
          });
        }
      }

      const targetRecurringTotal = Number((action.payload as PendingActionPayload)?.targetRecurringTotal ?? 0);
      if (
        !options?.skipSubscriptionSync &&
        !Number.isNaN(targetRecurringTotal) &&
        targetRecurringTotal > 0
      ) {
        try {
          await incrementalBillingService.syncRecurringSubscription({
            master: toBillingOwnerProfile(action),
            targetRecurringTotal,
            reason: `Atualização recorrente após ${action.actionType}`,
          });

          await pendingActionRepository.updatePayload(action.id, {
            ...buildAppliedPayload(action.payload as PendingActionPayload, options),
            subscriptionSyncStatus: "updated",
            subscriptionUpdatedAt: new Date().toISOString(),
          });
        } catch (subscriptionError) {
          console.error("[PendingActionUseCase] Falha ao sincronizar assinatura recorrente:", subscriptionError);
          await pendingActionRepository.updatePayload(action.id, {
            ...buildAppliedPayload(action.payload as PendingActionPayload, options),
            subscriptionSyncStatus: "failed",
          });
        }
      }

      if (!options?.waivedReason) {
        const { emitPurchaseConfirmedNotification } = await import(
          "@/app/api/useCases/backofficeEventNotifier/notifyPurchaseConfirmedSafe"
        );
        const totalCharge = Number((action.payload as PendingActionPayload)?.totalCharge ?? 0);
        const amountCents =
          Number.isFinite(totalCharge) && totalCharge > 0 ? Math.round(totalCharge * 100) : null;
        const resolvedPaymentId =
          paymentId || action.paymentId || action.checkoutId || `pending-action-${action.id}`;
        await emitPurchaseConfirmedNotification({
          saleOrigin: "pending_action",
          saleId: `pending-action-${action.id}`,
          paymentId: resolvedPaymentId,
          buyerName: action.master.fullName || action.master.email || "Cliente Corretor Studio",
          buyerEmail: action.master.email || "",
          buyerPhone: action.master.phone ?? null,
          planName: "Ação pendente / Upgrade",
          amountCents,
          paymentMethod: options?.externalPayment ? "EXTERNAL" : "PIX",
          provider: options?.externalPayment ? "EXTERNAL" : "ASAAS",
          confirmedAt: new Date(),
        });
      }

      return new Output(true, ["Ação pendente aplicada com sucesso"], [], appliedResult);
    } catch (error: any) {
      console.error("Erro ao aplicar ação pendente:", error);

      await pendingActionRepository.markFailed({
        id: action.id,
        paymentId: paymentId ?? action.paymentId,
        payload: {
          ...(action.payload as PendingActionPayload),
          paymentStatus: "FAILED",
        },
      });

      return new Output(false, [], [error?.message || "Erro ao aplicar ação pendente"], null);
    }
  }

  private async applyCreateTeam(
    tx: Prisma.TransactionClient,
    action: ResolvedPendingAction,
    paymentId?: string,
    applyOptions?: ApplyPendingActionOptions
  ): Promise<AppliedPendingActionResult> {
    const payload = (action.payload as PendingActionPayload) || {};
    const teamName = (payload.teamName as string | undefined) ?? (payload.name as string | undefined);

    if (!teamName) {
      throw new Error("Nome do time não informado na ação pendente");
    }

    const team = await pendingActionRepository.createTeam(tx, {
      name: teamName,
      masterId: action.masterId,
      isDefault: false,
      color: resolveTeamColor(payload.color),
      icon: resolveTeamIcon(payload.icon),
    });

    await pendingActionRepository.upsertTeamManagerMembership(tx, {
      teamId: team.id,
      profileId: action.masterId,
      functions: action.master.functions ?? [],
    });

    const requesterProfileId = payload.requestedByProfileId as string | undefined;
    const requesterFunctions = (payload.requestedByFunctions as UserFunction[] | undefined) ?? [];
    if (requesterProfileId && requesterProfileId !== action.masterId) {
      await pendingActionRepository.upsertTeamManagerMembership(tx, {
        teamId: team.id,
        profileId: requesterProfileId,
        functions: requesterFunctions,
      });
    }

    await pendingActionRepository.markApplied(tx, {
      id: action.id,
      paymentId: paymentId ?? action.paymentId,
      teamId: team.id,
      payload: buildAppliedPayload(payload, applyOptions),
    });

    return { teamId: team.id };
  }

  private async applyAddMember(
    tx: Prisma.TransactionClient,
    action: ResolvedPendingAction,
    paymentId?: string,
    applyOptions?: ApplyPendingActionOptions
  ): Promise<AppliedPendingActionResult> {
    const payload = (action.payload as PendingActionPayload) || {};
    const teamId = action.teamId || payload.teamId;
    const profileId = payload.profileId as string | undefined;

    if (!teamId || !profileId) {
      throw new Error("Dados insuficientes para adicionar membro");
    }

    const alreadyMember = await pendingActionRepository.hasTeamMembership(tx, {
      teamId,
      profileId,
    });

    if (!alreadyMember) {
      const role = (payload.role || "operator") as UserRole;
      await pendingActionRepository.createTeamMember(tx, {
        teamId,
        profileId,
        role,
        functions: (payload.functions as UserFunction[] | undefined) ?? [],
        canCreateAccountUsers: role === "manager" && payload.canCreateAccountUsers === true,
        canManageAccountTeams: role === "manager" && payload.canManageAccountTeams === true,
        canTransferAccountLeads:
          (role === "manager" || role === "backoffice") &&
          payload.canTransferAccountLeads === true,
      });
    }

    await pendingActionRepository.markApplied(tx, {
      id: action.id,
      paymentId: paymentId ?? action.paymentId,
      teamId,
      payload: buildAppliedPayload(payload, applyOptions),
    });

    return { teamId };
  }

  private async applyAddUser(
    tx: Prisma.TransactionClient,
    action: ResolvedPendingAction,
    paymentId?: string,
    applyOptions?: { paymentStatus?: string; waivedReason?: string; externalPayment?: ExternalPaymentMetadata }
  ): Promise<AppliedPendingActionResult> {
    const payload = (action.payload as PendingActionPayload) || {};
    const teamId = action.teamId || payload.teamId;
    const email = (payload.email as string | undefined)?.trim().toLowerCase();
    const name = payload.name as string | undefined;
    const phone = (payload.phone as string | undefined)?.trim() || undefined;
    const role = (payload.role || "operator") as UserRole;
    const functions = (payload.functions as UserFunction[] | undefined) ?? [];
    const paymentStatus = applyOptions?.paymentStatus ?? "CONFIRMED";

    if (!teamId || !email || !name) {
      throw new Error("Dados insuficientes para criar usuário");
    }

    const delegatedPermissions =
      {
        canCreateAccountUsers: role === "manager" && payload.canCreateAccountUsers === true,
        canManageAccountTeams: role === "manager" && payload.canManageAccountTeams === true,
        canTransferAccountLeads:
          (role === "manager" || role === "backoffice") &&
          payload.canTransferAccountLeads === true,
        canViewAllTeams:
          (role === "manager" || role === "backoffice") &&
          payload.canViewAllTeams === true,
      };

    let profile = await pendingActionRepository.findProfileIdByEmail(tx, email);

    if (!profile) {
      profile = await pendingActionRepository.createManagedProfile(tx, {
        fullName: name,
        email,
        phone,
        role,
        functions,
        managerId: action.masterId,
      });
    } else {
      await pendingActionRepository.assignProfileManager(tx, {
        profileId: profile.id,
        fullName: name,
        managerId: action.masterId,
      });
    }

    const alreadyMember = await pendingActionRepository.hasTeamMembership(tx, {
      teamId,
      profileId: profile.id,
    });

    const teamMemberAccess = {
      teamId,
      profileId: profile.id,
      role,
      functions,
      canCreateAccountUsers: delegatedPermissions.canCreateAccountUsers,
      canManageAccountTeams: delegatedPermissions.canManageAccountTeams,
      canTransferAccountLeads: delegatedPermissions.canTransferAccountLeads,
      canViewAllTeams: delegatedPermissions.canViewAllTeams,
    };

    if (!alreadyMember) {
      await pendingActionRepository.createTeamMemberAccess(tx, teamMemberAccess);
    } else {
      await pendingActionRepository.updateTeamMemberAccess(tx, teamMemberAccess);
    }

    const nextPaymentId =
      paymentStatus === "WAIVED" ? null : (paymentId ?? action.paymentId);

    await pendingActionRepository.markApplied(tx, {
      id: action.id,
      paymentId: nextPaymentId,
      teamId,
      payload: buildAppliedPayload(payload, applyOptions),
    });

    return {
      teamId,
      createdUser: {
        profileId: profile.id,
        email,
        name,
        role,
      },
    };
  }

  private async applyTransferTeam(
    tx: Prisma.TransactionClient,
    action: ResolvedPendingAction,
    paymentId?: string,
    applyOptions?: ApplyPendingActionOptions
  ): Promise<AppliedPendingActionResult> {
    const payload = (action.payload as PendingActionPayload) || {};
    const teamId = action.teamId || payload.teamId;
    const newMasterId = payload.newMasterId as string | undefined;

    if (!teamId || !newMasterId) {
      throw new Error("Dados insuficientes para transferir time");
    }

    const team = await pendingActionRepository.findTeamOwner(tx, teamId);

    if (!team) {
      throw new Error("Time não encontrado");
    }

    await pendingActionRepository.transferTeamOwnership(tx, { teamId, newMasterId });

    await pendingActionRepository.promoteMembershipToManager(tx, {
      teamId,
      profileId: newMasterId,
    });

    await pendingActionRepository.promoteProfileToMaster(tx, newMasterId);

    await pendingActionRepository.markApplied(tx, {
      id: action.id,
      paymentId: paymentId ?? action.paymentId,
      teamId,
      payload: buildAppliedPayload(payload, applyOptions),
    });

    return { teamId };
  }

  private async applyUpdateSubscriptionCredits(
    tx: Prisma.TransactionClient,
    action: ResolvedPendingAction,
    paymentId?: string,
    applyOptions?: ApplyPendingActionOptions
  ): Promise<AppliedPendingActionResult> {
    const payload = (action.payload as PendingActionPayload) || {};
    const addedTeamCredits = Math.max(0, Number(payload.addedTeamCredits ?? 0));
    const addedUserCredits = Math.max(0, Number(payload.addedUserCredits ?? 0));

    if (addedTeamCredits <= 0 && addedUserCredits <= 0) {
      throw new Error("Quantidade de créditos não informada");
    }

    await subscriptionCreditService.applyCreditAddition(tx, action.masterId, {
      teams: addedTeamCredits,
      users: addedUserCredits,
    });

    await pendingActionRepository.markApplied(tx, {
      id: action.id,
      paymentId: paymentId ?? action.paymentId,
      payload: buildAppliedPayload(payload, applyOptions),
    });

    return { teamId: action.teamId ?? "" };
  }

  /**
   * Upgrade de prazo (D28): o prazo novo começa na confirmação do pagamento, então o novo vencimento
   * é a data da aplicação mais os meses do prazo. Prazo e meses vêm do payload gravado na criação.
   */
  private async applyUpgradeSubscriptionCycle(
    tx: Prisma.TransactionClient,
    action: ResolvedPendingAction,
    paymentId?: string,
    applyOptions?: ApplyPendingActionOptions
  ): Promise<AppliedPendingActionResult> {
    const payload = (action.payload as PendingActionPayload) || {};
    const cycle = typeof payload.targetCycle === "string" ? payload.targetCycle : "";
    const months = Number(payload.targetMonths);

    if (!isKnownCycle(cycle) || !Number.isInteger(months) || months < 1) {
      throw new Error("Prazo do upgrade não informado na ação pendente");
    }

    // O valor pago foi calculado sobre o prazo e o vencimento de quando o upgrade foi criado. Se a
    // assinatura mudou desde então (renovou, subiu de prazo por outro caminho, atrasou ou cancelou),
    // aplicar este pagamento poderia rebaixar o prazo ou estender com crédito errado: não aplica e
    // deixa a ação falhar para revisão manual do pagamento.
    const current = await pendingActionRepository.findSubscriptionForUpgrade(tx, action.masterId);
    const quotedDueDate = typeof payload.currentDueDate === "string" ? new Date(payload.currentDueDate) : null;
    const unchangedSinceQuote =
      current !== null &&
      current.subscriptionStatus === "active" &&
      normalizeRenewalCycle(current.subscriptionCycle) === payload.currentCycle &&
      quotedDueDate !== null &&
      current.subscriptionNextDueDate?.getTime() === quotedDueDate.getTime();
    if (!unchangedSinceQuote || !isCycleUpgrade(normalizeRenewalCycle(current?.subscriptionCycle), cycle)) {
      throw new Error("A assinatura mudou depois da criação do upgrade; o pagamento precisa de revisão manual");
    }

    // Cotação vencida: o crédito foi calculado na criação e pagar depois pagaria menos do que vale.
    // Baixa externa e dispensa do backoffice são decisão do operador e não passam por esta trava.
    const operatorDecided = Boolean(applyOptions?.externalPayment || applyOptions?.waivedReason);
    if (!operatorDecided && Date.now() - action.createdAt.getTime() > CYCLE_UPGRADE_QUOTE_TTL_MS) {
      throw new Error("A cotação do upgrade venceu antes do pagamento; o pagamento precisa de revisão manual");
    }

    await pendingActionRepository.applySubscriptionCycleUpgrade(tx, {
      masterId: action.masterId,
      cycle,
      nextDueDate: addMonths(new Date(), months),
    });

    await pendingActionRepository.markApplied(tx, {
      id: action.id,
      paymentId: paymentId ?? action.paymentId,
      payload: buildAppliedPayload(payload, applyOptions),
    });

    return { teamId: action.teamId ?? "" };
  }

  /**
   * Melhor esforço: o upgrade já foi aplicado. Quem ainda tem assinatura recorrente no Asaas deixa
   * de ser cobrado por ela (evita cobrança em duplicidade). Se o corte falhar, o erro fica no log para repetição manual.
   */
  private async cutOverLegacyAsaas(action: ResolvedPendingAction): Promise<void> {
    if (!action.provider) return;
    try {
      await createLegacyAsaasRenewalCutover().cutOver(action.masterId, action.provider);
    } catch (error) {
      console.error("[PendingActionUseCase] falha no corte do Asaas após o upgrade de prazo", {
        pendingActionId: action.id,
        error,
      });
    }
  }

  private async sendAddedToTeamEmailForMember(action: ResolvedPendingAction) {
    const payload = (action.payload as PendingActionPayload) || {};
    const profileId = payload.profileId as string | undefined;
    const profileEmail = payload.profileEmail as string | undefined;
    const profileName = payload.profileName as string | undefined;

    if (!profileId) {
      return;
    }

    const profile = await pendingActionRepository.findProfileContact(profileId);

    const email = profileEmail || profile?.email;
    if (!email) {
      return;
    }

    const userName = profileName || profile?.fullName || email;
    const appUrl = getAppUrl({ removeTrailingSlash: true });
    const emailService = getEmailService();

    await emailService.sendEmailWithProfileTracking(
      {
        to: [email],
        subject: "Corretor Studio - Você foi adicionado a um novo time",
        html: buildAddedToTeamEmail({ userName, loginUrl: `${appUrl}/sign-in` }),
      },
      { category: "access_invite", sourceType: "pending_action_added_to_team" }
    );
  }

  private async sendInviteForCreatedUser(
    action: ResolvedPendingAction,
    createdUser: CreatedPendingUser
  ) {
    try {
      const supabaseAdmin = createSupabaseAdmin();
      const emailService = getEmailService();
      const redirectTo = getFullUrl("/set-password");

      if (!supabaseAdmin) {
        return;
      }

      const { data, error } = await supabaseAdmin.auth.admin.generateLink({
        type: "invite",
        email: createdUser.email,
        options: {
          redirectTo,
          data: {
            name: createdUser.name,
            invited: true,
            first_access: true,
          },
        },
      });

      if (error || !data?.properties?.action_link) {
        throw new Error("Erro ao gerar link de convite");
      }

      const supabaseUserId = (data as any)?.user?.id as string | undefined;
      if (supabaseUserId) {
        await pendingActionRepository.linkProfileSupabaseIdentity(
          createdUser.profileId,
          supabaseUserId
        );
      }

      await emailService.sendOperatorInviteEmail({
        operatorName: createdUser.name,
        operatorEmail: createdUser.email,
        operatorRole: createdUser.role,
        managerName: action.master.fullName || action.master.email,
        inviteUrl: buildSetPasswordEmailAuthLink(data, "invite"),
      });
    } catch (inviteError) {
      console.warn("Erro ao enviar convite do usuário pendente:", inviteError);
    }
  }
}

export const pendingActionUseCase = new PendingActionUseCase();
