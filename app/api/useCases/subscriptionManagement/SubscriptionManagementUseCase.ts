import { Output } from "@/lib/output";
import { prisma } from "@/app/api/infra/data/prisma";
import { getBillingSummary } from "@/app/api/services/billing/TeamBillingService";
import { asaasSubscriptionSyncService } from "@/app/api/services/billing/AsaasSubscriptionSyncService";
import { subscriptionCreditService } from "@/app/api/services/billing/SubscriptionCreditService";
import { incrementalBillingService } from "@/app/api/services/billing/IncrementalBillingService";
import {
  calculateProportionalAddonCharge,
  ProportionalChargeError,
} from "@/app/api/services/billing/proportionalAddonCharge";
import { billingRepository } from "@/app/api/infra/data/repositories/billing/BillingRepository";
import { getFullUrl } from "@/lib/utils/app-url";
import {
  assertCardChoiceAllowedForMaster,
  resolveAvailableBillingTypesForMaster,
} from "@/app/api/services/billing/ExistingCardSubscriberService";
import { PaymentMethodUnavailableError } from "@/lib/payment-methods/availability";
import { markedUnavailableOutput } from "@/lib/payment-methods/route-guard";
import { createAsaasClient, type AsaasAccountId } from "@/lib/asaas";
import { AsaasSubscriptionService } from "@/app/api/services/AsaasSubscription/AsaasSubscriptionService";
import type { 
  ISubscriptionManagementUseCase, 
  UpdatePaymentMethodDTO 
} from "./ISubscriptionManagementUseCase";

type CreditUpdateInput = {
  action?: unknown;
  resource?: unknown;
  quantity?: unknown;
  billingType?: unknown;
};

interface AsaasPaymentItem {
  id: string;
  customer?: string;
  status?: string;
  value?: number;
  dueDate?: string;
  dateCreated?: string;
  clientPaymentDate?: string;
  paymentDate?: string;
  description?: string;
  billingType?: string;
  invoiceUrl?: string;
  bankSlipUrl?: string;
  invoiceNumber?: string;
}

type ProfileSubscriptionSnapshot = {
  asaasSubscriptionId: string | null;
  asaasSubscriptionAccount: AsaasAccountId;
  subscriptionStatus: string | null;
  subscriptionPlan: string | null;
  subscriptionStartDate: Date | null;
  subscriptionEndDate: Date | null;
  trialEndDate: Date | null;
  subscriptionNextDueDate: Date | null;
  subscriptionCycle: string | null;
  hasPermanentSubscription: boolean;
  subscriptionLastSyncedAt?: Date | null;
  product?: { name: string } | null;
};

const SYNC_STALE_MS = 60 * 60 * 1000;

function getCycleLabel(cycle: string | null | undefined): string {
  switch (cycle) {
    case "WEEKLY":
      return "Semanal";
    case "BIWEEKLY":
      return "Quinzenal";
    case "QUARTERLY":
      return "Trimestral";
    case "SEMIANNUALLY":
      return "Semestral";
    case "YEARLY":
      return "Anual";
    case "MONTHLY":
    default:
      return "Mensal";
  }
}

function shouldSync(lastSyncedAt: Date | null | undefined): boolean {
  if (!lastSyncedAt) return true;
  return Date.now() - lastSyncedAt.getTime() > SYNC_STALE_MS;
}

export class SubscriptionManagementUseCase implements ISubscriptionManagementUseCase {
  private async getBillingOwnerBySupabaseId(supabaseId: string, options?: { masterOnly?: boolean }) {
    const requester = await prisma.profile.findUnique({
      where: { supabaseId },
      select: { id: true, isMaster: true, managerId: true },
    });

    if (!requester) return null;
    if (options?.masterOnly && !requester.isMaster) return null;

    const ownerId = requester.isMaster ? requester.id : requester.managerId;
    if (!ownerId) return null;

    return prisma.profile.findUnique({
      where: { id: ownerId },
      select: {
        id: true,
        fullName: true,
        email: true,
        cpfCnpj: true,
        phone: true,
        postalCode: true,
        address: true,
        addressNumber: true,
        neighborhood: true,
        complement: true,
        asaasCustomerId: true,
        asaasCustomerAccount: true,
        asaasSubscriptionId: true,
        asaasSubscriptionAccount: true,
        subscriptionStatus: true,
        subscriptionNextDueDate: true,
        subscriptionCycle: true,
        hasPermanentSubscription: true,
        hasUnlimitedUsers: true,
        timezone: true,
        isMaster: true,
      },
    });
  }

  private async getProfileSubscription(profileId: string): Promise<ProfileSubscriptionSnapshot | null> {
    try {
      return await prisma.profileSubscription.findUnique({
        where: { profileId },
        select: {
          asaasSubscriptionId: true,
          subscriptionStatus: true,
          subscriptionPlan: true,
          subscriptionStartDate: true,
          subscriptionEndDate: true,
          trialEndDate: true,
          subscriptionNextDueDate: true,
          subscriptionCycle: true,
          hasPermanentSubscription: true,
          subscriptionLastSyncedAt: true,
          asaasSubscriptionAccount: true,
          product: { select: { name: true } },
        },
      });
    } catch (error) {
      console.info("[SubscriptionManagementUseCase] Campo de sync indisponível, usando assinatura sem lastSyncedAt.", error);
      return prisma.profileSubscription.findUnique({
        where: { profileId },
        select: {
          asaasSubscriptionId: true,
          subscriptionStatus: true,
          subscriptionPlan: true,
          subscriptionStartDate: true,
          subscriptionEndDate: true,
          trialEndDate: true,
          subscriptionNextDueDate: true,
          subscriptionCycle: true,
          hasPermanentSubscription: true,
          asaasSubscriptionAccount: true,
        },
      });
    }
  }

  private async fetchAllCustomerPayments(
    customerId: string,
    accountId: AsaasAccountId = "primary",
  ): Promise<AsaasPaymentItem[]> {
    const limit = 100;
    let offset = 0;
    let totalCount: number | null = null;
    const items: AsaasPaymentItem[] = [];
    const client = createAsaasClient(accountId);

    for (let iteration = 0; iteration < 30; iteration += 1) {
      const params = new URLSearchParams({
        customer: customerId,
        offset: String(offset),
        limit: String(limit),
      });

      const response = await client.request(`${client.endpoints.payments}?${params.toString()}`, {
        method: "GET",
      });

      const chunk = Array.isArray(response?.data)
        ? (response.data as AsaasPaymentItem[])
        : [];

      if (totalCount === null && Number.isFinite(Number(response?.totalCount))) {
        totalCount = Number(response.totalCount);
      }

      if (chunk.length === 0) {
        break;
      }

      items.push(...chunk);
      offset += chunk.length;

      if (chunk.length < limit) {
        break;
      }

      if (totalCount !== null && offset >= totalCount) {
        break;
      }
    }

    return items;
  }

  private getInvoiceSortTimestamp(invoice: AsaasPaymentItem): number {
    const reference = invoice.dueDate ?? invoice.dateCreated;
    if (!reference) return 0;

    const parsed = new Date(reference);
    return Number.isNaN(parsed.getTime()) ? 0 : parsed.getTime();
  }

  private normalizeMoney(value: unknown): number {
    if (typeof value === "number") return value;
    if (typeof value === "string") {
      const parsed = Number.parseFloat(value);
      return Number.isFinite(parsed) ? parsed : 0;
    }
    return 0;
  }

  async syncSubscription(supabaseId: string): Promise<Output> {
    try {
      if (!supabaseId) {
        return new Output(false, [], ["Não autenticado"], null);
      }

      const billingOwner = await this.getBillingOwnerBySupabaseId(supabaseId);
      if (!billingOwner) {
        return new Output(false, [], ["Conta responsável pela assinatura não encontrada"], null);
      }

      const syncedAt = await asaasSubscriptionSyncService.syncFromAsaas(billingOwner.id);

      return new Output(true, ["Assinatura sincronizada com sucesso"], [], {
        syncedAt: syncedAt?.toISOString() ?? null,
      });
    } catch (error) {
      console.error("[SubscriptionManagementUseCase][syncSubscription]", error);
      return new Output(false, [], ["Erro ao sincronizar assinatura"], null);
    }
  }

  async updateCredits(supabaseId: string, input: CreditUpdateInput): Promise<Output> {
    try {
      const action = input.action === "remove" ? "remove" : input.action === "add" ? "add" : null;
      const resource = input.resource === "team" ? "team" : input.resource === "user" ? "user" : null;
      const quantity = typeof input.quantity === "number" ? input.quantity : Number(input.quantity);

      if (!action || !resource || !Number.isInteger(quantity) || quantity < 1) {
        return new Output(false, [], ["Dados de créditos inválidos"], null);
      }

      const owner = await this.getBillingOwnerBySupabaseId(supabaseId, { masterOnly: true });
      if (!owner) {
        return new Output(false, [], ["Apenas o master pode atualizar créditos"], null);
      }

      if (owner.hasPermanentSubscription) {
        return new Output(false, [], ["Assinaturas vitalícias não precisam de gestão de créditos"], null);
      }

      // Cobrança incremental: quem já tem cartão na assinatura mantém o cartão (token existente).
      await assertCardChoiceAllowedForMaster(input.billingType, owner);

      const currentSummary = await getBillingSummary(owner.id);
      if (resource === "user" && currentSummary.hasUnlimitedUsers) {
        return new Output(
          false,
          [],
          ["Plano anual já possui usuários ilimitados. A gestão de créditos de usuários está desabilitada."],
          null
        );
      }

      const teams = resource === "team" ? quantity : 0;
      const users = resource === "user" ? quantity : 0;

      if (action === "remove") {
        const removal = await subscriptionCreditService.removeCredits(owner.id, { teams, users });

        await incrementalBillingService.syncRecurringSubscription({
          master: owner,
          targetRecurringTotal: removal.targetRecurringTotal,
          reason: "Remoção de créditos de assinatura",
        });

        return new Output(true, ["Créditos removidos com sucesso"], [], removal.summary);
      }

      const projection = await subscriptionCreditService.projectCreditAddition(owner.id, { teams, users });
      if (projection.billingDelta <= 0) {
        return new Output(false, [], ["Não há cobrança incremental para estes créditos"], null);
      }

      const endDate = await billingRepository.getSubscriptionEndDate(owner.id);
      let charge: ReturnType<typeof calculateProportionalAddonCharge>;
      try {
        charge = calculateProportionalAddonCharge({ billingDelta: projection.billingDelta, endDate });
      } catch (error) {
        if (error instanceof ProportionalChargeError) {
          return new Output(false, [], [error.message], null);
        }
        throw error;
      }
      const { remainingMonths, totalCharge } = charge;
      const addonLabel = resource === "team" ? "Créditos de times" : "Créditos de usuários";
      const addonDetail = `${quantity} ${quantity === 1 ? "crédito" : "créditos"} de ${
        resource === "team" ? "time" : "usuário"
      }`;

      const pendingAction = await prisma.pendingAction.create({
        data: {
          masterId: owner.id,
          actionType: "update_subscription_credits",
          status: "pending",
          payload: {
            addonType: resource,
            addonLabel,
            addonDetail,
            addedTeamCredits: teams,
            addedUserCredits: users,
            billingType: input.billingType === "CREDIT_CARD" ? "CREDIT_CARD" : "PIX",
            billingDelta: projection.billingDelta,
            targetRecurringTotal: projection.targetRecurringTotal,
            totalCharge,
            remainingMonths,
            maxInstallments: remainingMonths,
          },
        },
        select: { id: true },
      });

      return new Output(true, ["Checkout de créditos criado"], [], {
        pendingActionId: pendingAction.id,
        checkoutUrl: getFullUrl(`/addon-checkout/${pendingAction.id}`),
        amount: totalCharge,
      });
    } catch (error) {
      if (error instanceof PaymentMethodUnavailableError) return markedUnavailableOutput(error);
      console.error("[SubscriptionManagementUseCase][updateCredits]", error);
      return new Output(false, [], ["Erro ao atualizar créditos"], null);
    }
  }

  
  async getSubscription(supabaseId: string): Promise<Output> {
    try {
      // Validação
      if (!supabaseId) {
        return new Output(
          false,
          [],
          ['ID do usuário é obrigatório'],
          null
        );
      }

      const requesterProfile = await prisma.profile.findUnique({
        where: { supabaseId }
      });

      if (!requesterProfile) {
        return new Output(
          false,
          [],
          ['Usuário não encontrado'],
          null
        );
      }

      const masterIdForBilling = requesterProfile.isMaster ? requesterProfile.id : requesterProfile.managerId;
      if (!masterIdForBilling) {
        return new Output(true, ['Nenhuma assinatura ativa encontrada'], [], null);
      }

      const profile =
        masterIdForBilling === requesterProfile.id
          ? requesterProfile
          : await prisma.profile.findUnique({ where: { id: masterIdForBilling } });

      if (!profile) {
        return new Output(false, [], ['Master responsável pela assinatura não encontrado'], null);
      }

      const profileSubscription = await this.getProfileSubscription(masterIdForBilling);
      const hasPermanentSubscription =
        profileSubscription?.hasPermanentSubscription === true || profile.hasPermanentSubscription;
      const asaasSubscriptionId = profileSubscription?.asaasSubscriptionId ?? profile.asaasSubscriptionId;

      // Verificar se tem asaasSubscriptionId (campo mais confiável)
      if (!asaasSubscriptionId && !hasPermanentSubscription) {
        return new Output(
          true,
          ['Nenhuma assinatura ativa encontrada'],
          [],
          null
        );
      }

      let billingSummary: any | null = null;
      try {
        billingSummary = await getBillingSummary(masterIdForBilling);
      } catch (err) {
        console.warn("[SubscriptionManagementUseCase] Falha ao calcular billing summary:", err);
        billingSummary = null;
      }

      // Fallback legacy: contar usuários linkados via managerId (modelo antigo).
      // Quando um usuário não-master consulta esta tela, precisamos computar na ótica do master pagante,
      // não do próprio usuário.
      const legacyMasterId = masterIdForBilling ?? profile.id;

      const actualOperatorCount = await prisma.profile.count({
        where: {
          managerId: legacyMasterId,
          role: { in: ["operator", "manager"] },
        },
      });

      const subscriptionPlan = profileSubscription?.subscriptionPlan ?? profile.subscriptionPlan;
      const subscriptionStatus = profileSubscription?.subscriptionStatus ?? profile.subscriptionStatus;
      const subscriptionCycle = profileSubscription?.subscriptionCycle ?? profile.subscriptionCycle ?? "MONTHLY";
      const subscriptionNextDueDate =
        profileSubscription?.subscriptionNextDueDate ??
        profile.subscriptionNextDueDate ??
        profileSubscription?.subscriptionEndDate ??
        profile.subscriptionEndDate;
      const subscriptionStartedAt =
        profileSubscription?.subscriptionStartDate ?? profile.subscriptionStartDate ?? profile.createdAt;
      const lastSyncedAt = profileSubscription?.subscriptionLastSyncedAt ?? null;
      const totalValue =
        hasPermanentSubscription
          ? 0
          : subscriptionPlan === "free_trial"
            ? 0
            : billingSummary?.totalPrice ?? null;

      if (!hasPermanentSubscription && shouldSync(lastSyncedAt)) {
        void asaasSubscriptionSyncService.syncFromAsaas(masterIdForBilling).catch((syncError) => {
          console.error("[SubscriptionManagementUseCase] Falha no sync assíncrono da assinatura:", syncError);
        });
      }

      const availableBillingTypes = await resolveAvailableBillingTypesForMaster({
        asaasSubscriptionId,
        asaasSubscriptionAccount:
          profileSubscription?.asaasSubscriptionAccount ?? profile.asaasSubscriptionAccount,
      });

      // Formatar dados da assinatura
      const subscriptionData = {
        availableBillingTypes,
        id: asaasSubscriptionId || 'permanent-subscription',
        subscriptionAsaasId: asaasSubscriptionId || 'permanent-subscription',
        status: hasPermanentSubscription ? 'active' : (subscriptionStatus || 'active'),
        value: totalValue,
        nextDueDate: subscriptionNextDueDate?.toISOString() || '',
        cycle: subscriptionCycle,
        cycleLabel: getCycleLabel(subscriptionCycle),
        subscriptionStartedAt: subscriptionStartedAt?.toISOString(),
        lastSyncedAt: lastSyncedAt?.toISOString(),
        description: hasPermanentSubscription ? 'Assinatura Vitalícia (Sem Custo)' :
                     subscriptionPlan === 'free_trial' ? 'Período de teste' :
                     profileSubscription?.product?.name ?? 'Plano Manager Base',
        billingType: 'CREDIT_CARD',
        hasPermanentSubscription,
        customer: {
          name: profile.fullName || 'Usuário',
          email: profile.email
        },
        externalReference: profile.asaasCustomerId || undefined,
        createdAt: subscriptionStartedAt?.toISOString() || profile.createdAt.toISOString(),
        billingSummary: billingSummary
          ? {
              ...billingSummary,
              totalPrice: Number(Number(billingSummary.totalPrice).toFixed(2)),
            }
          : null,
        planDetails: {
          plan: subscriptionPlan,
          // Mantemos operatorCount por compatibilidade (UI antiga). Agora representa usuários cobrados (distinct, exceto master).
          operatorCount: billingSummary?.billableUsers ?? actualOperatorCount,
          teamCount: billingSummary?.teamCount,
          distinctUserCount: billingSummary?.distinctUserCount,
          trialEndDate: (profileSubscription?.trialEndDate ?? profile.trialEndDate)?.toISOString()
        }
      };

      return new Output(
        true,
        ['Assinatura recuperada com sucesso'],
        [],
        subscriptionData
      );

    } catch (error) {
      console.error('Erro ao buscar assinatura:', error);
      return new Output(
        false,
        [],
        ['Erro interno ao buscar assinatura'],
        null
      );
    }
  }

  async getInvoices(supabaseId: string): Promise<Output> {
    try {
      // Validação
      if (!supabaseId) {
        return new Output(
          false,
          [],
          ['ID do usuário é obrigatório'],
          null
        );
      }

      // Buscar profile do usuário
      const profile = await prisma.profile.findUnique({
        where: { supabaseId },
        select: {
          id: true,
          supabaseId: true,
          fullName: true,
          email: true,
          isMaster: true,
          managerId: true,
          asaasCustomerId: true,
          asaasCustomerAccount: true,
          asaasSubscriptionId: true,
          asaasSubscriptionAccount: true,
        }
      });

      if (!profile) {
        return new Output(
          false,
          [],
          ['Usuário não encontrado'],
          null
        );
      }

      const billingOwnerId = profile.isMaster ? profile.id : profile.managerId;
      const billingOwner =
        billingOwnerId && billingOwnerId !== profile.id
          ? await prisma.profile.findUnique({
              where: { id: billingOwnerId },
              select: {
                id: true,
                fullName: true,
                email: true,
                asaasCustomerId: true,
                asaasCustomerAccount: true,
                asaasSubscriptionId: true,
                asaasSubscriptionAccount: true,
              },
            })
          : profile;

      if (!billingOwner) {
        return new Output(false, [], ['Master responsável pela assinatura não encontrado'], null);
      }

      // DA2 (20 — Assinaturas — Backend E2, C16): resolve o client Asaas pela
      // conta armazenada no ponteiro usado — customer/subscription podem
      // pertencer a contas diferentes durante a janela dual. Fan-out real nas
      // duas contas (mutação #2 da SPEC) depende do ledger da migração
      // ([[30 — Migração de Conta (execução) — Backend]], ainda não
      // implementado nesta base) para saber o customerId da conta antiga
      // após o cutover — sem isso, roteamos para a conta correta do ponteiro
      // atual, o que já resolve C16 (cancel/faturas/retry quebrando 404 na
      // conta errada pós-cutover).
      const customerAccount: AsaasAccountId = billingOwner.asaasCustomerAccount ?? "primary";
      const subscriptionAccount: AsaasAccountId = billingOwner.asaasSubscriptionAccount ?? "primary";

      const profileSubscription = await this.getProfileSubscription(billingOwner.id);
      let customerId = billingOwner.asaasCustomerId;
      const asaasSubscriptionId = profileSubscription?.asaasSubscriptionId ?? billingOwner.asaasSubscriptionId;

      // Fallback para cenários legados onde o customer não foi persistido no profile
      if (!customerId && asaasSubscriptionId) {
        try {
          const client = createAsaasClient(subscriptionAccount);
          const subscription = await client.request(
            `${client.endpoints.subscriptions}/${asaasSubscriptionId}`,
            { method: "GET" }
          ) as { customer?: string };

          if (subscription?.customer) {
            customerId = subscription.customer;
          }
        } catch (subscriptionError) {
          console.error('[SubscriptionManagementUseCase][getInvoices] Erro ao buscar assinatura no Asaas:', subscriptionError);
        }
      }

      if (!customerId) {
        return new Output(
          true,
          ['Nenhuma fatura encontrada'],
          [],
          []
        );
      }

      const allPayments = await this.fetchAllCustomerPayments(customerId, customerAccount);

      const invoices = allPayments
        .filter((item) => item.customer === customerId)
        .sort((a, b) => this.getInvoiceSortTimestamp(b) - this.getInvoiceSortTimestamp(a))
        .map((item) => ({
          id: item.id,
          status: item.status ?? 'PENDING',
          value: this.normalizeMoney(item.value),
          dueDate: item.dueDate ?? '',
          paymentDate: item.clientPaymentDate ?? item.paymentDate ?? undefined,
          description: item.description ?? profileSubscription?.product?.name ?? 'Fatura de assinatura',
          billingType: item.billingType ?? 'UNDEFINED',
          invoiceUrl: item.invoiceUrl ?? undefined,
          bankSlipUrl: item.bankSlipUrl ?? undefined,
          invoiceNumber: item.invoiceNumber ?? undefined,
        }));

      return new Output(
        true,
        ['Faturas recuperadas com sucesso'],
        [],
        invoices
      );

    } catch (error) {
      console.error('Erro ao buscar faturas:', error);
      return new Output(
        false,
        [],
        ['Erro interno ao buscar faturas'],
        null
      );
    }
  }

  async cancelSubscription(supabaseId: string, reason?: string): Promise<Output> {
    try {
      if (!supabaseId) {
        return new Output(
          false,
          [],
          ['ID do usuário é obrigatório'],
          null
        );
      }

      const profile = await prisma.profile.findUnique({
        where: { supabaseId },
        select: {
          id: true,
          subscriptionId: true,
          asaasSubscriptionId: true,
          asaasSubscriptionAccount: true,
          subscription: {
            select: { asaasSubscriptionId: true },
          },
        },
      });

      const asaasSubscriptionId =
        profile?.subscription?.asaasSubscriptionId ||
        profile?.asaasSubscriptionId ||
        profile?.subscriptionId;

      if (!profile || !asaasSubscriptionId) {
        return new Output(
          false,
          [],
          ['Assinatura não encontrada'],
          null
        );
      }

      // DA2/DA4 (20 — Assinaturas — Backend E2, C16): resolve o client pela
      // conta do ponteiro. Para "legacy" a escrita é a exceção documentada
      // (cancelar assinatura legada enquanto ela drena é legítimo) — prefere
      // PUT status INACTIVE ao DELETE, alinhado ao invariante do plano de
      // migração (M5.6 usa o mesmo verbo).
      const subscriptionAccount: AsaasAccountId = profile.asaasSubscriptionAccount ?? "primary";

      // Fail-closed: Asaas primeiro; só então marca local (Estágio 2 / C2)
      try {
        if (subscriptionAccount === "legacy") {
          await AsaasSubscriptionService.updateSubscription(
            asaasSubscriptionId,
            { status: "INACTIVE" },
            "legacy",
          );
        } else {
          await AsaasSubscriptionService.cancelSubscription(asaasSubscriptionId, subscriptionAccount);
        }
      } catch (asaasError) {
        console.error('[SubscriptionManagementUseCase][cancelSubscription] Asaas falhou', {
          supabaseId,
          asaasSubscriptionId,
          reason,
          error: asaasError,
        });
        return new Output(
          false,
          [],
          ['Não foi possível cancelar a assinatura no Asaas. Tente novamente.'],
          null
        );
      }

      await prisma.profile.update({
        where: { id: profile.id },
        data: {
          subscriptionStatus: 'canceled',
          subscriptionEndDate: new Date(),
        },
      });

      await prisma.profileSubscription.updateMany({
        where: { profileId: profile.id },
        data: {
          subscriptionStatus: 'canceled',
          subscriptionEndDate: new Date(),
        },
      });

      console.info('[SubscriptionManagementUseCase][cancelSubscription] cancelado', {
        profileId: profile.id,
        asaasSubscriptionId,
        reason,
      });

      return new Output(
        true,
        ['Assinatura cancelada com sucesso'],
        [],
        { cancelledAt: new Date().toISOString() }
      );

    } catch (error) {
      console.error('Erro ao cancelar assinatura:', error);
      return new Output(
        false,
        [],
        ['Erro interno ao cancelar assinatura'],
        null
      );
    }
  }

  async updatePaymentMethod(
    supabaseId: string, 
    paymentData: UpdatePaymentMethodDTO
  ): Promise<Output> {
    try {
      if (!supabaseId) {
        return new Output(
          false,
          [],
          ['ID do usuário é obrigatório'],
          null
        );
      }

      const errors: string[] = [];
      if (!paymentData.creditCardHolderName) errors.push('Nome do titular é obrigatório');
      if (!paymentData.creditCardNumber) errors.push('Número do cartão é obrigatório');
      if (!paymentData.creditCardExpiryMonth) errors.push('Mês de validade é obrigatório');
      if (!paymentData.creditCardExpiryYear) errors.push('Ano de validade é obrigatório');
      if (!paymentData.creditCardCcv) errors.push('CVV é obrigatório');

      if (errors.length > 0) {
        return new Output(false, [], errors, null);
      }

      const profile = await prisma.profile.findUnique({
        where: { supabaseId },
        select: {
          id: true,
          subscriptionId: true,
          asaasSubscriptionId: true,
          asaasCustomerId: true,
          subscription: { select: { asaasSubscriptionId: true } },
        },
      });

      const asaasSubscriptionId =
        profile?.subscription?.asaasSubscriptionId ||
        profile?.asaasSubscriptionId ||
        profile?.subscriptionId;

      if (!profile || !asaasSubscriptionId) {
        return new Output(
          false,
          [],
          ['Assinatura não encontrada'],
          null
        );
      }

      // Ainda sem tokenização completa no Asaas nesta etapa — fail-closed (não mentir sucesso)
      console.info('[SubscriptionManagementUseCase][updatePaymentMethod] não implementado no Asaas', {
        profileId: profile.id,
        asaasSubscriptionId,
      });
      return new Output(
        false,
        [],
        ['Atualização de cartão ainda não disponível. Contate o suporte ou atualize via portal Asaas.'],
        null
      );

    } catch (error) {
      console.error('Erro ao atualizar método de pagamento:', error);
      return new Output(
        false,
        [],
        ['Erro interno ao atualizar método de pagamento'],
        null
      );
    }
  }

  async retryPayment(supabaseId: string, invoiceId: string): Promise<Output> {
    try {
      if (!supabaseId) {
        return new Output(
          false,
          [],
          ['ID do usuário é obrigatório'],
          null
        );
      }

      if (!invoiceId) {
        return new Output(
          false,
          [],
          ['ID da fatura é obrigatório'],
          null
        );
      }

      const profile = await prisma.profile.findUnique({
        where: { supabaseId },
        select: {
          id: true,
          asaasCustomerId: true,
          asaasCustomerAccount: true,
          subscriptionId: true,
          asaasSubscriptionId: true,
          asaasSubscriptionAccount: true,
          subscription: { select: { asaasSubscriptionId: true } },
        },
      });

      const asaasSubscriptionId =
        profile?.subscription?.asaasSubscriptionId ||
        profile?.asaasSubscriptionId ||
        profile?.subscriptionId;

      if (!profile || !asaasSubscriptionId) {
        return new Output(
          false,
          [],
          ['Assinatura não encontrada'],
          null
        );
      }

      // DA2 (20 — Assinaturas — Backend E2, C16): pay_ do retry pertence à
      // conta da assinatura que o originou — cartão tokenizado legado só
      // funciona na conta legada (limitação do provedor).
      const subscriptionAccount: AsaasAccountId = profile.asaasSubscriptionAccount ?? "primary";
      const asaasClient = createAsaasClient(subscriptionAccount);

      // Ownership: fatura deve pertencer ao customer/subscription do caller.
      let payment: {
        id?: string;
        customer?: string;
        subscription?: string;
      };
      try {
        payment = await asaasClient.request(`${asaasClient.endpoints.payments}/${invoiceId}`, {
          method: 'GET',
        });
      } catch (lookupError) {
        console.error('[SubscriptionManagementUseCase][retryPayment] fatura não encontrada', {
          supabaseId,
          invoiceId,
          error: lookupError,
        });
        return new Output(false, [], ['Fatura não encontrada no Asaas'], null);
      }

      const ownsCustomer =
        !!profile.asaasCustomerId && payment.customer === profile.asaasCustomerId;
      const ownsSubscription =
        !!payment.subscription && payment.subscription === asaasSubscriptionId;

      if (!ownsCustomer && !ownsSubscription) {
        console.warn('[SubscriptionManagementUseCase][retryPayment] ownership negado', {
          supabaseId,
          invoiceId,
          paymentCustomer: payment.customer,
          paymentSubscription: payment.subscription,
        });
        return new Output(
          false,
          [],
          ['Fatura não pertence à assinatura deste usuário'],
          null
        );
      }

      try {
        await asaasClient.request(`${asaasClient.endpoints.payments}/${invoiceId}/payWithCreditCard`, {
          method: 'POST',
          body: JSON.stringify({}),
        });
      } catch (asaasError) {
        console.error('[SubscriptionManagementUseCase][retryPayment] Asaas falhou', {
          supabaseId,
          invoiceId,
          error: asaasError,
        });
        return new Output(
          false,
          [],
          ['Não foi possível retentar o pagamento no Asaas. Verifique a fatura ou o cartão.'],
          null
        );
      }

      return new Output(
        true,
        ['Tentativa de pagamento iniciada'],
        [],
        { retriedAt: new Date().toISOString() }
      );

    } catch (error) {
      console.error('Erro ao retentar pagamento:', error);
      return new Output(
        false,
        [],
        ['Erro interno ao retentar pagamento'],
        null
      );
    }
  }
}

// Instância única
export const subscriptionManagementUseCase = new SubscriptionManagementUseCase();
