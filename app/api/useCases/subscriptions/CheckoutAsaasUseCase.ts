import { Output } from "@/lib/output";
import { asaasFetch, asaasApi, createAsaasClient, type AsaasAccountId } from "@/lib/asaas";
import { AsaasSubscriptionService } from "@/app/api/services/AsaasSubscription/AsaasSubscriptionService";
import { getEmailService } from "@/lib/services/EmailService";
import { createSupabaseAdmin as createSupabaseAdminClient } from "@/lib/supabase/server";
import { getFullUrl } from "@/lib/utils/app-url";
import { toBillingCycle } from "@/lib/billing/resolvePrice";
import { addMonthsInTz, formatIntimezone, resolveTimezone, startOfDayInTz } from "@/lib/dates";
import { invalidateAccountAccessStatusCache } from "@/lib/cache/invalidation";
import { registrationPhoneError } from "@/lib/masks";
import type { UserRole } from "@prisma/client";
import {
  profileRepository as defaultProfileRepository,
  type IProfileRepository,
} from "@/app/api/infra/data/repositories/profile/ProfileRepository";
import { teamRepository as defaultTeamRepository } from "@/app/api/infra/data/repositories/team/TeamRepository";
import type { ITeamRepository } from "@/app/api/infra/data/repositories/team/ITeamRepository";
import { teamMembersRepository as defaultTeamMembersRepository } from "@/app/api/infra/data/repositories/teamMembers/TeamMembersRepository";
import type { ITeamMembersRepository } from "@/app/api/infra/data/repositories/teamMembers/ITeamMembersRepository";
import {
  pendingOperatorRepository as defaultPendingOperatorRepository,
  DUPLICATE_ACTIVE_CHECKOUT_ERROR,
} from "@/app/api/infra/data/repositories/pendingOperator/PendingOperatorRepository";
import type { IPendingOperatorRepository } from "@/app/api/infra/data/repositories/pendingOperator/IPendingOperatorRepository";
import {
  asaasCustomerGateway as defaultAsaasCustomerGateway,
} from "@/app/api/infra/gateways/asaasCustomer/AsaasCustomerGateway";
import type { IAsaasCustomerGateway } from "@/app/api/infra/gateways/asaasCustomer/IAsaasCustomerGateway";
import {
  billingPriceResolver as defaultBillingPriceResolver,
} from "@/app/api/services/billingPricing/BillingPriceResolver"
import type {
  BillingPriceCycle,
  BillingPriceMethod,
  IBillingPriceResolver,
} from "@/app/api/shared/billing/billingPriceTypes"
import {
  billingCheckoutIntentRepository as defaultBillingCheckoutIntentRepository,
} from "@/app/api/infra/data/repositories/billingCheckoutIntent/BillingCheckoutIntentRepository"
import type { IBillingCheckoutIntentRepository } from "@/app/api/infra/data/repositories/billingCheckoutIntent/IBillingCheckoutIntentRepository"
import { BillingCheckoutIntentService } from "@/app/api/services/billingCheckoutIntent/BillingCheckoutIntentService"
import { hashBillingQuote } from "@/lib/billing/billingCheckoutIntent"

// Mesmo TTL de AddOnCheckoutUseCase.ts (T-40.x) — checkout hospedado do
// Asaas expira depois disso.
const PENDING_OPERATOR_CHECKOUT_TTL_MS = 24 * 60 * 60 * 1000;

function isPendingOperatorCheckoutExpired(createdAt: Date): boolean {
  return Date.now() - createdAt.getTime() > PENDING_OPERATOR_CHECKOUT_TTL_MS;
}

// Helper para detectar ambiente de produção
function getIsProduction() {
  const asaasEnv = process.env.ASAAS_ENV;
  if (asaasEnv) {
    return asaasEnv === 'production';
  }
  return process.env.NODE_ENV === 'production';
}

export interface CreateCheckoutData {
  supabaseId: string;
  fullName: string;
  email: string;
  phone: string;
  cpfCnpj?: string;
  postalCode?: string;
  address?: string;
  addressNumber?: string;
  neighborhood?: string;
  complement?: string;
  city?: string;
  state?: string;
  billingType?: 'CREDIT_CARD' | 'PIX' | 'BOLETO';
  productId?: string;
  billingCycle?: BillingPriceCycle;
}

export interface CreateOperatorCheckoutData {
  managerId: string;
  teamId?: string;
  operatorData: {
    name: string;
    email: string;
    phone: string;
    role: string;
    functions?: ("SDR" | "CLOSER")[];
  };
}

export interface ICheckoutAsaasUseCase {
  createSubscriptionCheckout(data: CreateCheckoutData): Promise<Output>;
  createOperatorCheckout(data: CreateOperatorCheckoutData): Promise<Output>;
  processCheckoutPaid(checkoutId: string, account: AsaasAccountId): Promise<Output>;
  processOperatorCheckoutPaid(
    checkoutSessionId: string,
    paymentId: string,
    account: AsaasAccountId
  ): Promise<Output>;
}

/**
 * E4/E5 de [[10 — Fundações Multi-conta — Backend]]: este UseCase estava em
 * dipPrismaInUseCaseAllowlist/nonRepositoryDatabaseAccessAllowlist/
 * prismaIncludeAllowlist — tocá-lo (C33: filtro por conta em
 * processCheckoutPaid; DA5: criação de customer via gateway) obriga o
 * refactor DIP completo na mesma mudança (agents.md). Todo acesso a Prisma
 * passou para repositories injetados (SRP/DIP); as 3 entradas saem do
 * allowlist no mesmo PR.
 */
export class CheckoutAsaasUseCase implements ICheckoutAsaasUseCase {
  constructor(
    private readonly profileRepository: IProfileRepository = defaultProfileRepository,
    private readonly teamRepository: ITeamRepository = defaultTeamRepository,
    private readonly teamMembersRepository: ITeamMembersRepository = defaultTeamMembersRepository,
    private readonly pendingOperatorRepository: IPendingOperatorRepository = defaultPendingOperatorRepository,
    private readonly asaasCustomerGateway: IAsaasCustomerGateway = defaultAsaasCustomerGateway,
    private readonly billingPriceResolver: IBillingPriceResolver = defaultBillingPriceResolver,
    private readonly billingCheckoutIntentRepository: IBillingCheckoutIntentRepository = defaultBillingCheckoutIntentRepository,
  ) {}

  /**
   * Cria link de pagamento (checkout) no Asaas para assinatura
   * Retorna URL para redirecionar o cliente
   */
  async createSubscriptionCheckout(data: CreateCheckoutData): Promise<Output> {
    let asaasCustomerId: string | null = null;
    let customerWasCreated = false;
    let isFirstCheckoutAttempt = false;
    let profileId: string | null = null;

    try {
      console.info('🛒 [createSubscriptionCheckout] Iniciando criação de checkout:', {
        supabaseId: data.supabaseId,
        email: data.email
      });

      // 1. Buscar ou criar cliente Asaas
      const profile = await this.profileRepository.findBySupabaseId(data.supabaseId);

      if (!profile) {
        return new Output(false, [], ['Usuário não encontrado'], null);
      }

      profileId = profile.id;

      // Verificar se é a primeira tentativa de checkout (processo de registro)
      // Se não tem asaasCustomerId e não tem subscriptionId, é a primeira vez
      isFirstCheckoutAttempt = !profile.asaasCustomerId && !profile.subscriptionId;

      if (isFirstCheckoutAttempt) {
        console.info('🆕 [createSubscriptionCheckout] Primeira tentativa de checkout - rollback ativo');
      }

      asaasCustomerId = profile.asaasCustomerId;

      // Criar cliente no Asaas se não existir
      if (!asaasCustomerId) {
        console.info('👤 [createSubscriptionCheckout] Criando cliente no Asaas...');

        // Usar dados do Profile (recém-criado) ou fallback dos dados do request
        const mobilePhone = (profile.phone || data.phone)?.replace(/\D/g, '') || undefined;
        const cpfCnpj = (profile.cpfCnpj || data.cpfCnpj)?.replace(/\D/g, '') || undefined;
        const postalCode = (profile.postalCode || data.postalCode)?.replace(/\D/g, '') || '01310100';
        const address = profile.address || data.address || 'Não informado';
        const addressNumber = profile.addressNumber || data.addressNumber || 'S/N';
        const province = profile.neighborhood || data.neighborhood || 'Centro'; // Province = Bairro
        const complement = profile.complement || data.complement || undefined;
        const name = profile.fullName || data.fullName;
        const email = profile.email || data.email;

        console.info('📍 [createSubscriptionCheckout] Dados do cliente:', {
          name,
          email,
          postalCode,
          address,
          addressNumber,
          province,
          complement,
          dataSource: profile.neighborhood ? 'profile' : 'request',
        });

        try {
          // E5 de [[10 — Fundações Multi-conta — Backend]] (DA5/M4.8):
          // criação de customer via AsaasCustomerGateway — nunca POST
          // /customers direto. O gateway fixa externalReference = profile.id
          // (a conta antiga não tinha isso, plano §7.1) e notificationDisabled.
          const customer = await this.asaasCustomerGateway.createCustomer({
            profileId: profile.id,
            name,
            email,
            mobilePhone,
            cpfCnpj,
            postalCode,
            address,
            addressNumber,
            province,
            complement,
          });

          asaasCustomerId = customer.id;
          customerWasCreated = true;

          // Salvar customer ID no profile (marca asaasCustomerAccount=primary — M4.7)
          await this.profileRepository.updateAsaasCustomerId(profile.id, asaasCustomerId);

          console.info('✅ [createSubscriptionCheckout] Cliente Asaas criado:', asaasCustomerId);
        } catch (customerError: any) {
          console.error('❌ [createSubscriptionCheckout] Erro ao criar cliente Asaas:', customerError);
          return new Output(
            false,
            [],
            [`Erro ao criar cliente no sistema de pagamentos: ${customerError.message}`],
            null
          );
        }
      }

      const billingType: BillingPriceMethod = data.billingType ?? "CREDIT_CARD"
      const billingCycle = data.billingCycle ?? "monthly"
      const checkoutValue = await this.billingPriceResolver.resolvePrice({
        featureSlug: "crm",
        productId: data.productId,
        cycle: billingCycle,
        method: billingType,
      })
      if (checkoutValue == null) {
        return new Output(false, [], ["Preço do produto e ciclo não estão disponíveis no catálogo"], null)
      }

      // 2. Criar Asaas Checkout com assinatura recorrente
      // nextDueDate = data da PRIMEIRA cobrança (hoje, para cobrar no ato)
      // A segunda cobrança será automaticamente agendada para +1 mês (MONTHLY)
      const ownerTz = resolveTimezone(profile.timezone);
      const periodStart = startOfDayInTz(new Date(), ownerTz);
      const nextDueDateStr = formatIntimezone(periodStart, "yyyy-MM-dd HH:mm:ss", ownerTz);
      const endDate = addMonthsInTz(periodStart, 12, ownerTz);
      const endDateStr = formatIntimezone(endDate, "yyyy-MM-dd HH:mm:ss", ownerTz);

      console.info('📝 [createSubscriptionCheckout] Criando Asaas Checkout...');
      console.info('📅 [createSubscriptionCheckout] Datas da assinatura:', {
        firstPayment: nextDueDateStr,
        endDate: endDateStr,
        cycle: 'MONTHLY - próxima cobrança em +30 dias'
      });

      // ✅ IMPORTANTE: Asaas exige billingTypes com um único valor.
      // billingTypes: ['CREDIT_CARD'] habilita PIX, Boleto e Cartão no checkout.
      // ⚠️ LIMITAÇÃO ASAAS: chargeTypes RECURRENT só funciona com CREDIT_CARD
      // Para PIX/Boleto com assinatura, usamos DETACHED e criamos
      // subscription via webhook após o primeiro pagamento.
      const billingTypes = [billingType];
      const chargeTypes = ['DETACHED'];

      console.info('💳 [createSubscriptionCheckout] Configuração:', {
        billingTypes,
        chargeTypes,
        note: 'Múltiplas formas de pagamento - primeiro pagamento apenas'
      });

      const checkoutData: any = {
        customer: asaasCustomerId,
        billingTypes,
        chargeTypes,
        items: [
          {
            name: 'Plano Professional',
            description: 'Sistema completo de gestão de leads com pipeline Kanban, analytics em tempo real e gestão de equipe.',
            value: checkoutValue,
            quantity: 1,
          }
        ],
        callback: {
          successUrl: getFullUrl('/checkout-return'),
          cancelUrl: getFullUrl(`/sign-up?deleteUser=${data.supabaseId}`),
          expiredUrl: getFullUrl(`/sign-up?deleteUser=${data.supabaseId}`),
          autoRedirect: true,
        },
      };

      // ❌ IMPORTANTE: Com chargeTypes DETACHED não podemos incluir subscription
      // A subscription será criada via webhook após o primeiro pagamento ser confirmado
      // Isso permite que o usuário escolha PIX, Boleto ou Cartão
      console.info('ℹ️ [createSubscriptionCheckout] Checkout para primeiro pagamento');
      console.info('ℹ️ [createSubscriptionCheckout] Subscription será criada via webhook após confirmação');

      const checkout = await asaasFetch(asaasApi.checkouts, {
        method: 'POST',
        body: JSON.stringify(checkoutData),
      });

      console.info('✅ [createSubscriptionCheckout] Checkout criado:', checkout.id);

      // 3. Construir URL do checkout
      const checkoutUrl = `https://${getIsProduction() ? 'www' : 'sandbox'}.asaas.com/checkoutSession/show?id=${checkout.id}`;
      console.info('🔗 [createSubscriptionCheckout] Checkout URL:', checkoutUrl);

      // 3. Salvar informações no profile
      await this.profileRepository.markProfileCheckoutTrialStarted(profile.id);

      console.info('🎉 [createSubscriptionCheckout] Checkout criado com sucesso!');

      return new Output(
        true,
        ['Checkout criado com sucesso'],
        [],
        {
          checkoutUrl,
          checkoutId: checkout.id,
        }
      );

    } catch (error: any) {
      console.error('❌ [createSubscriptionCheckout] Erro:', error);

      // Traduzir mensagens de erro comuns do Asaas
      let errorMessage = error.message || 'Erro desconhecido';

      if (errorMessage.includes('domínio')) {
        errorMessage = 'Configure um domínio na sua conta Asaas para criar checkouts. Acesse: Minha Conta → Informações';
      }

      // ROLLBACK COMPLETO: Se é a primeira tentativa de checkout, deletar o usuário
      if (isFirstCheckoutAttempt && data.supabaseId) {
        console.warn('⚠️ [createSubscriptionCheckout] Primeira tentativa falhou - iniciando rollback completo do usuário');

        try {
          // 1. Deletar profile do banco de dados
          if (profileId) {
            console.info('🗑️ [createSubscriptionCheckout] Rollback: Deletando profile do banco...');
            const deleted = await this.profileRepository.deleteProfile(data.supabaseId);
            if (!deleted) {
              throw new Error('Falha ao deletar profile no rollback');
            }
            console.info('✅ [createSubscriptionCheckout] Profile deletado');
          }

          // 2. Deletar usuário do Supabase Auth
          const supabaseAdmin = createSupabaseAdminClient();
          if (supabaseAdmin) {
            console.info('🗑️ [createSubscriptionCheckout] Rollback: Deletando usuário do Supabase Auth...');
            const { error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(
              data.supabaseId
            );

            if (deleteError) {
              console.error('❌ [createSubscriptionCheckout] Erro ao deletar usuário do Auth:', deleteError);
            } else {
              console.info('✅ [createSubscriptionCheckout] Usuário deletado do Auth');
            }
          }

          console.info('✅ [createSubscriptionCheckout] Rollback completo concluído');

          return new Output(
            false,
            [],
            [
              'Erro no processo de registro. Por favor, tente criar sua conta novamente.',
              `Detalhes: ${errorMessage}`
            ],
            null
          );

        } catch (rollbackError: any) {
          console.error('❌ [createSubscriptionCheckout] Erro crítico no rollback:', rollbackError);

          return new Output(
            false,
            [],
            [
              'Erro crítico no processo de registro.',
              'Entre em contato com o suporte informando este erro.',
              `Detalhes: ${errorMessage}`
            ],
            null
          );
        }
      }

      // Rollback parcial: Se não é primeira tentativa, apenas limpar asaasCustomerId
      if (customerWasCreated && asaasCustomerId) {
        try {
          console.warn('🔄 [createSubscriptionCheckout] Rollback parcial: Removendo asaasCustomerId...');
          await this.profileRepository.clearAsaasCustomerId(data.supabaseId);
          console.info('✅ [createSubscriptionCheckout] Rollback parcial concluído');
        } catch (rollbackError) {
          console.error('❌ [createSubscriptionCheckout] Erro no rollback parcial:', rollbackError);
        }
      }

      return new Output(
        false,
        [],
        [`Erro ao criar checkout: ${errorMessage}`],
        null
      );
    }
  }

  /**
   * Cria checkout para adicionar operador à assinatura existente do manager
   * Incrementa o valor da assinatura em +R$ 19,90
   */
  async createOperatorCheckout(data: CreateOperatorCheckoutData): Promise<Output> {
    let pendingOperatorId: string | null = null;

    try {
      console.info('🛒 [createOperatorCheckout] Iniciando criação de checkout para operador:', {
        managerId: data.managerId,
        operatorEmail: data.operatorData.email
      });

      const phoneError = registrationPhoneError(data.operatorData.phone);
      if (phoneError) {
        return new Output(false, [], [phoneError], null);
      }

      // 1. Buscar manager e validar
      const manager = await this.profileRepository.findBySupabaseId(data.managerId);

      if (!manager) {
        return new Output(false, [], ['Manager não encontrado'], null);
      }

      if (manager.role !== 'manager') {
        return new Output(false, [], ['Apenas managers podem adicionar operadores'], null);
      }

      if (!manager.subscriptionStatus || manager.subscriptionStatus === 'canceled') {
        return new Output(false, [], ['Manager não possui assinatura ativa'], null);
      }

      if (!manager.asaasCustomerId) {
        return new Output(false, [], ['Manager não possui customer Asaas configurado'], null);
      }

      if (!manager.asaasSubscriptionId) {
        return new Output(false, [], ['Manager não possui assinatura Asaas configurada'], null);
      }

      // 2. Verificar se email do operador já existe
      const existingUser = await this.profileRepository.findByEmail(data.operatorData.email);

      if (existingUser) {
        return new Output(false, [], ['Email já está em uso'], null);
      }

      // Achado Codex (PR #1137, P1, round 8): sem este bloqueio, dois
      // checkouts para o mesmo e-mail sob o mesmo manager (criados antes de
      // qualquer pagamento confirmar — a checagem acima ainda não achava
      // ninguém) podiam os dois ser pagos; o segundo webhook resolveria o
      // e-mail para o Profile criado pelo primeiro (mesmo managerId) e
      // trataria como retomada, incrementando a assinatura de novo sem
      // provisionar um segundo operador de verdade.
      const activeCheckout = await this.pendingOperatorRepository.findActiveByManagerAndEmail(
        manager.id,
        data.operatorData.email
      );
      if (activeCheckout) {
        if (!isPendingOperatorCheckoutExpired(activeCheckout.createdAt)) {
          return new Output(
            false,
            [],
            ['Já existe um checkout pendente para este e-mail'],
            null
          );
        }
        // Achado Codex/cursor[bot] (PR #1137, P1, round 11): o índice único
        // parcial (WHERE operatorCreated = false, migration 20260902151915)
        // não tem noção de TTL — uma linha expirada continua bloqueando o
        // par manager/e-mail para sempre (P2002 no INSERT abaixo) até
        // alguém removê-la. Remove a linha abandonada agora, no mesmo
        // instante em que a regra de expiração da aplicação já decidiu
        // liberá-la.
        await this.pendingOperatorRepository.deleteById(activeCheckout.id);
      }

      // 3. Criar pendingOperator no banco
      const resolvedTeamId = data.teamId;
      if (resolvedTeamId) {
        const team = await this.teamRepository.findMasterRef(resolvedTeamId);
        if (!team) {
          return new Output(false, [], ['Time não encontrado'], null);
        }
        if (team.masterId !== manager.id) {
          return new Output(false, [], ['Apenas o master do time pode adicionar operadores'], null);
        }
      }

      let pendingOperator: { id: string };
      try {
        pendingOperator = await this.pendingOperatorRepository.create({
          managerId: manager.id,
          teamId: resolvedTeamId ?? null,
          name: data.operatorData.name,
          email: data.operatorData.email,
          phone: data.operatorData.phone,
          role: data.operatorData.role,
          functions: data.operatorData.functions ?? [],
          paymentId: 'pending',
          subscriptionId: manager.asaasSubscriptionId,
          paymentStatus: 'PENDING',
          paymentMethod: 'UNDEFINED',
        });
      } catch (error) {
        // Achado Codex (PR #1137, P1, round 9): o preflight
        // (findActiveByManagerAndEmail) sozinho não é atômico — duas
        // requisições concorrentes podem as duas passar por ele antes de
        // qualquer INSERT. O índice único parcial (migration
        // 20260902151915) fecha a invariante no banco; aqui só traduz a
        // violação de unicidade na mesma mensagem amigável do preflight.
        if (error instanceof Error && error.message === DUPLICATE_ACTIVE_CHECKOUT_ERROR) {
          return new Output(
            false,
            [],
            ['Já existe um checkout pendente para este e-mail'],
            null
          );
        }
        throw error;
      }

      pendingOperatorId = pendingOperator.id;
      console.info('💾 [createOperatorCheckout] PendingOperator criado:', pendingOperatorId);

      // 3.1 E4 (C22/DA2): o checkout novo (POST /checkouts) só existe na
      // conta primary. Enviar um asaasCustomerId legacy quebra com "invalid
      // customer" — resolve um par novo na primary via gateway (DA6) e
      // persiste no profile (mesmo padrão de createSubscriptionCheckout),
      // em vez de tentar reusar o cus_ legado.
      let operatorCheckoutCustomerId = manager.asaasCustomerId;
      if (manager.asaasCustomerAccount === 'legacy') {
        console.info(
          `🔁 [createOperatorCheckout] manager ${manager.id} tem customer legacy ` +
            `(${manager.asaasCustomerId}) — criando par novo na conta primary via gateway.`
        );
        const newCustomer = await this.asaasCustomerGateway.createCustomer({
          profileId: manager.id,
          name: manager.fullName || manager.email,
          email: manager.email,
          cpfCnpj: manager.cpfCnpj || undefined,
          phone: manager.phone || undefined,
          postalCode: manager.postalCode || undefined,
          address: manager.address || undefined,
          addressNumber: manager.addressNumber || undefined,
          complement: manager.complement || undefined,
          province: manager.neighborhood || undefined,
        });
        await this.profileRepository.updateAsaasCustomerId(manager.id, newCustomer.id);
        operatorCheckoutCustomerId = newCustomer.id;
      }

      // 4. Criar Asaas Checkout para licença adicional
      // Usar checkout hospedado do Asaas (permite escolher forma de pagamento)
      const ownerTz = resolveTimezone(manager.timezone);
      const periodStart = startOfDayInTz(new Date(), ownerTz);
      const nextDueDateStr = formatIntimezone(periodStart, "yyyy-MM-dd HH:mm:ss", ownerTz);
      const endDate = addMonthsInTz(periodStart, 12, ownerTz);
      const endDateStr = formatIntimezone(endDate, "yyyy-MM-dd HH:mm:ss", ownerTz);

      console.info('📝 [createOperatorCheckout] Criando Asaas Checkout...');
      console.info('📅 [createOperatorCheckout] Datas:', {
        firstPayment: nextDueDateStr,
        endDate: endDateStr,
      });

      const operatorPrice = await this.billingPriceResolver.resolvePrice({
        featureSlug: "extra-user",
        cycle: "monthly",
        method: "CREDIT_CARD",
      })
      if (operatorPrice == null) {
        return new Output(false, [], ["Preço de usuário adicional indisponível no catálogo"], null)
      }

      const checkoutData: any = {
        customer: operatorCheckoutCustomerId,
        billingTypes: ['CREDIT_CARD'], // Apenas cartão para assinatura recorrente
        chargeTypes: ['RECURRENT'],
        subscription: {
          cycle: 'MONTHLY',
          nextDueDate: nextDueDateStr,
          endDate: endDateStr,
          externalReference: `pending-operator-${pendingOperatorId}`, // ExternalReference na subscription
        },
        items: [
          {
            name: 'Licença Operador',
            description: `Acesso completo à plataforma - ${data.operatorData.email}`,
            value: operatorPrice,
            quantity: 1,
          }
        ],
        callback: {
          successUrl: getFullUrl(`/${data.managerId}/manager-users?operatorAdded=true`),
          cancelUrl: getFullUrl(`/${data.managerId}/manager-users?operatorCanceled=true`),
          expiredUrl: getFullUrl(`/${data.managerId}/manager-users?operatorExpired=true`),
          autoRedirect: true,
        },
      };

      const checkout = await asaasFetch(asaasApi.checkouts, {
        method: 'POST',
        body: JSON.stringify(checkoutData),
      });

      console.info('✅ [createOperatorCheckout] Checkout criado:', checkout.id);

      // 5. Atualizar pendingOperator com checkoutId — asaasFetch (M4.5) só
      // cria checkout na conta primary, nunca legacy.
      await this.pendingOperatorRepository.updatePaymentId(pendingOperatorId, checkout.id, 'primary');

      // 6. Construir URL do checkout
      const checkoutUrl = `https://${getIsProduction() ? 'www' : 'sandbox'}.asaas.com/checkoutSession/show?id=${checkout.id}`;
      console.info('🔗 [createOperatorCheckout] Checkout URL:', checkoutUrl);

      console.info('🎉 [createOperatorCheckout] Checkout criado com sucesso!');

      return new Output(
        true,
        ['Checkout criado com sucesso'],
        [],
        {
          checkoutUrl,
          checkoutId: checkout.id,
          pendingOperatorId,
        }
      );

    } catch (error: any) {
      console.error('❌ [createOperatorCheckout] Erro:', error);

      // Rollback: deletar pendingOperator se foi criado
      if (pendingOperatorId) {
        try {
          console.warn('🔄 [createOperatorCheckout] Rollback: Deletando pendingOperator...');
          await this.pendingOperatorRepository.deleteById(pendingOperatorId);
          console.info('✅ [createOperatorCheckout] Rollback concluído');
        } catch (rollbackError) {
          console.error('❌ [createOperatorCheckout] Erro no rollback:', rollbackError);
        }
      }

      // Traduzir mensagens de erro comuns do Asaas
      let errorMessage = error.message || 'Erro desconhecido';

      if (errorMessage.includes('domínio')) {
        errorMessage = 'Configure um domínio na sua conta Asaas para criar checkouts. Acesse: Minha Conta → Informações';
      }

      return new Output(
        false,
        [],
        [`Erro ao criar checkout: ${errorMessage}`],
        null
      );
    }
  }

  /**
   * Processa webhook quando checkout de operador é pago
   * Incrementa assinatura do manager e cria operador
   * @param checkoutSessionId - ID da sessão de checkout (checkoutSession do payment)
   * @param paymentId - ID do pagamento confirmado
   * @param account - conta Asaas do evento (E4/C22): a cobrança e a
   * subscription novas criadas pelo checkout vivem nesta conta; a assinatura
   * ANTIGA do manager pode viver em outra (asaasSubscriptionAccount).
   */
  async processOperatorCheckoutPaid(
    checkoutSessionId: string,
    paymentId: string,
    account: AsaasAccountId
  ): Promise<Output> {
    try {
      console.info('💰 [processOperatorCheckoutPaid] Processando pagamento:', {
        checkoutSessionId,
        paymentId,
        account,
      });

      // 1. Buscar pendingOperator pelo checkoutSessionId (salvo como
      // paymentId) — achado Codex (PR #1137, P1, round 7): filtra pela
      // conta do evento (account) além do checkoutSessionId, porque um
      // checkoutSessionId histórico da legacy pode colidir com um novo da
      // primary (C33).
      const pendingOperator = await this.pendingOperatorRepository.findByPaymentIdWithManager(
        checkoutSessionId,
        account
      );

      if (!pendingOperator) {
        console.warn('⚠️ [processOperatorCheckoutPaid] PendingOperator não encontrado para checkoutSessionId:', checkoutSessionId);
        return new Output(false, [], ['Operador pendente não encontrado'], null);
      }

      if (pendingOperator.operatorCreated) {
        console.info('ℹ️ [processOperatorCheckoutPaid] Operador já foi criado anteriormente');
        return new Output(false, [], ['Operador já foi criado'], null);
      }

      // 2. Buscar payment no Asaas para obter subscription (nasceu no
      // checkout, na conta do evento).
      const eventClient = createAsaasClient(account);
      const payment = await eventClient.request(
        `${eventClient.endpoints.payments}/${paymentId}`,
        { method: 'GET' }
      );

      if (!payment.subscription) {
        console.warn('⚠️ [processOperatorCheckoutPaid] Pagamento não vinculado a subscription');
        return new Output(false, [], ['Pagamento não vinculado a assinatura'], null);
      }

      const newSubscriptionId = payment.subscription;
      console.info('📋 [processOperatorCheckoutPaid] Informações:', {
        paymentId,
        subscriptionId: newSubscriptionId,
        checkoutSessionId
      });

      // 3. CRÍTICO: Atualizar assinatura do manager no Asaas
      // Buscar assinatura antiga e nova
      const manager = pendingOperator.manager;
      const oldSubscriptionId = manager.asaasSubscriptionId;

      if (!oldSubscriptionId) {
        return new Output(false, [], ['Manager não possui assinatura anterior'], null);
      }

      console.info('🔍 [processOperatorCheckoutPaid] Buscando assinaturas:', {
        old: oldSubscriptionId,
        new: newSubscriptionId
      });

      // Achado Codex (PR #1137, P1) + achado cursor[bot] no mesmo PR: o
      // rethrow do E4 (webhook outbox) torna este método retryable — sem
      // barreira, uma retentativa após o PUT (mas antes do deleteById) leria
      // o valor JÁ incrementado e somaria +R$19,90 de novo. cursor[bot]
      // apontou que marcar o incremento SÓ DEPOIS do PUT ainda deixa uma
      // janela (queda entre o PUT e o markSubscriptionUpdated): o marcador
      // agora é gravado ANTES do PUT — reduz a janela insegura para "gravou
      // a marca mas nem chegou a chamar o PUT" (bem mais estreita que "PUT
      // respondeu 200 mas a escrita no nosso banco falhou"). Efeito colateral
      // aceito conscientemente: se o PUT falhar DEPOIS de marcado, a
      // assinatura fica temporariamente abaixo do valor correto até
      // reconciliação manual — pior cenário é sub-cobrança, nunca dupla
      // cobrança (a assimetria certa: nunca cobrar duas vezes).
      if (pendingOperator.paymentStatus !== 'SUBSCRIPTION_UPDATED') {
        await this.pendingOperatorRepository.markSubscriptionUpdated(pendingOperator.id);

        // E4 (C22/DA2): a assinatura ANTIGA do manager roteia pela conta onde
        // ela de fato vive — pode ser diferente da conta do evento/checkout.
        const oldSubscriptionAccount = manager.asaasSubscriptionAccount;
        const oldSubscriptionClient = createAsaasClient(oldSubscriptionAccount);

        // Buscar valor atual da assinatura antiga
        const oldSubscription = await oldSubscriptionClient.request(
          `${oldSubscriptionClient.endpoints.subscriptions}/${oldSubscriptionId}`,
          { method: 'GET' }
        );

        const billingCycle = toBillingCycle(oldSubscription.cycle);
        const operatorPrice = billingCycle
          ? await this.billingPriceResolver.resolvePrice({
              featureSlug: "extra-user",
              cycle: billingCycle,
              method: oldSubscription.billingType,
            })
          : null;
        if (operatorPrice == null) {
          throw new Error("Preço de usuário adicional indisponível no catálogo");
        }
        const newValue = oldSubscription.value + operatorPrice;
        console.info('💰 [processOperatorCheckoutPaid] Incrementando valor:', {
          oldValue: oldSubscription.value,
          newValue,
          increment: operatorPrice
        });

        try {
          // Atualizar assinatura antiga com novo valor
          await oldSubscriptionClient.request(
            `${oldSubscriptionClient.endpoints.subscriptions}/${oldSubscriptionId}`,
            {
              method: 'PUT',
              body: JSON.stringify({ value: newValue })
            }
          );
          console.info('✅ [processOperatorCheckoutPaid] Assinatura do manager atualizada');
        } catch (incrementError) {
          // Marcador já gravado (para nunca dobrar a cobrança numa
          // retentativa) mas o incremento pode não ter sido aplicado de
          // fato — precisa de reconciliação manual, log distinto e
          // greppável para não passar despercebido.
          console.error(
            '🚨 [processOperatorCheckoutPaid] PUT de incremento falhou APÓS marcar SUBSCRIPTION_UPDATED — ' +
              'assinatura pode estar sub-cobrada, requer reconciliação manual',
            { managerId: manager.id, oldSubscriptionId, pendingOperatorId: pendingOperator.id, incrementError }
          );
          throw incrementError;
        }
      } else {
        console.info(
          '↩️ [processOperatorCheckoutPaid] Assinatura já incrementada em tentativa anterior — pulando PUT'
        );
      }

      // Cancelar nova subscription (usamos apenas para gerar o checkout —
      // nasceu na conta do evento, mesmo client do payment acima).
      try {
        await eventClient.request(
          `${eventClient.endpoints.subscriptions}/${newSubscriptionId}`,
          {
            method: 'DELETE'
          }
        );
        console.info('✅ [processOperatorCheckoutPaid] Nova subscription cancelada');
      } catch (cancelError) {
        console.warn('⚠️ [processOperatorCheckoutPaid] Erro ao cancelar nova subscription:', cancelError);
        // Não bloqueia o fluxo
      }

      // 4. Criar usuário no Supabase Auth + perfil (achado Codex/cursor[bot]
      // no PR #1137, P1: idempotente por e-mail — se uma tentativa anterior
      // já criou o usuário/perfil e caiu antes do deleteById, o
      // pendingOperator ainda existe e esta função é alcançada de novo pelo
      // retry; sem este resume, o createUser falharia com "e-mail já
      // registrado" para sempre. A janela em que isto é seguro é exatamente
      // "perfil já existe, mas o pendingOperator ainda não foi deletado" —
      // depois do deleteById este registro nunca mais é encontrado por
      // findByPaymentIdWithManager, então incrementOperatorCount abaixo
      // ainda roda exatamente uma vez por operador, com ou sem resume.
      const existingOperatorProfile = await this.profileRepository.findByEmail(pendingOperator.email);
      let operator: { id: string; email: string };

      // Achado Codex/cursor[bot] (PR #1137, P1, round 6): um Profile com
      // este e-mail pode existir SEM ter sido criado por esta tentativa —
      // um cadastro paralelo pode correr entre o convite e a confirmação
      // do pagamento (race). Resumir sem checar a origem concederia
      // membership no time do manager pagante a uma identidade não
      // correlacionada (entitlement indevido). managerId é o correlator:
      // só createOperatorProfileFromPendingOperator desta mesma execução
      // (abaixo) grava managerId = manager.id.
      if (existingOperatorProfile && existingOperatorProfile.managerId !== manager.id) {
        console.error(
          '❌ [processOperatorCheckoutPaid] E-mail já pertence a um perfil não correlacionado a este checkout',
          { email: pendingOperator.email, existingProfileId: existingOperatorProfile.id }
        );
        return new Output(
          false,
          [],
          ['E-mail já está em uso por um cadastro não relacionado a este checkout'],
          null
        );
      }

      if (existingOperatorProfile) {
        console.info(
          '↩️ [processOperatorCheckoutPaid] Perfil já existe para este e-mail — retomando provisionamento',
          { profileId: existingOperatorProfile.id }
        );
        operator = existingOperatorProfile;
      } else {
        console.info('👤 [processOperatorCheckoutPaid] Criando usuário no Supabase...');

        const supabaseAdmin = createSupabaseAdminClient();
        if (!supabaseAdmin) {
          return new Output(false, [], ['Erro ao conectar com autenticação'], null);
        }

        // Gerar senha temporária
        const tempPassword = Math.random().toString(36).slice(-12);

        const { data: authUser, error: authError } = await supabaseAdmin.auth.admin.createUser({
          email: pendingOperator.email,
          password: tempPassword,
          email_confirm: true,
          user_metadata: {
            full_name: pendingOperator.name,
            role: pendingOperator.role,
            manager_id: manager.supabaseId,
          }
        });

        let authUserId: string;

        if (authError?.code === 'email_exists') {
          // Achado Codex (PR #1137, P1, follow-up de 27ac1321): createUser
          // sucedeu numa tentativa anterior, mas createOperatorProfileFromPendingOperator
          // falhou depois (profile ainda não existe — o resume acima não
          // achou nada). Sem isto, o retry cai aqui de novo e falha para
          // sempre com "e-mail já registrado". generateLink com
          // type "recovery" só resolve para um usuário JÁ existente (nunca
          // cria um novo), então serve como lookup por e-mail.
          console.info(
            '↩️ [processOperatorCheckoutPaid] E-mail já existe no Supabase Auth — recuperando identidade existente'
          );
          const { data: recovery, error: recoveryError } = await supabaseAdmin.auth.admin.generateLink({
            type: 'recovery',
            email: pendingOperator.email,
          });
          if (recoveryError || !recovery?.user?.id) {
            console.error(
              '❌ [processOperatorCheckoutPaid] Erro ao recuperar usuário existente:',
              recoveryError
            );
            return new Output(false, [], ['Erro ao criar usuário no sistema de autenticação'], null);
          }
          // Achado Codex/cursor[bot] (PR #1137, P1, round 6): generateLink
          // resolve QUALQUER usuário existente com este e-mail — pode ser
          // uma identidade pré-existente sem relação nenhuma com este
          // checkout. Só reaproveita se o user_metadata.manager_id bater
          // com o manager pagante — o mesmo valor gravado no createUser
          // acima numa tentativa anterior desta execução.
          if (recovery.user.user_metadata?.manager_id !== manager.supabaseId) {
            console.error(
              '❌ [processOperatorCheckoutPaid] Identidade recuperada no Auth não corresponde a este checkout',
              { email: pendingOperator.email, recoveredUserId: recovery.user.id }
            );
            return new Output(
              false,
              [],
              ['E-mail já está em uso por um cadastro não relacionado a este checkout'],
              null
            );
          }
          authUserId = recovery.user.id;
        } else if (authError || !authUser?.user) {
          console.error('❌ [processOperatorCheckoutPaid] Erro ao criar usuário:', authError);
          return new Output(false, [], ['Erro ao criar usuário no sistema de autenticação'], null);
        } else {
          authUserId = authUser.user.id;
          console.info('✅ [processOperatorCheckoutPaid] Usuário criado no Supabase:', authUserId);
        }

        // 5. Criar perfil do operador no banco
        const created = await this.profileRepository.createOperatorProfileFromPendingOperator({
          supabaseId: authUserId,
          fullName: pendingOperator.name,
          email: pendingOperator.email,
          phone: pendingOperator.phone,
          role: pendingOperator.role as UserRole,
          functions: (pendingOperator.functions ?? []) as ("SDR" | "CLOSER")[],
          managerId: manager.id,
        });
        operator = created;

        console.info('✅ [processOperatorCheckoutPaid] Operador criado no banco:', operator.id);
      }

      // 5.1 Vincular operador ao time (TeamMember)
      let targetTeamId = pendingOperator.teamId;
      if (!targetTeamId) {
        targetTeamId = await this.teamRepository.findDefaultTeamIdByMaster(manager.id);
      }

      if (targetTeamId) {
        const existingMember = await this.teamMembersRepository.findExistingMember(
          targetTeamId,
          operator.id
        );

        if (!existingMember) {
          await this.teamMembersRepository.createMember({
            teamId: targetTeamId,
            profileId: operator.id,
            role: (pendingOperator.role || 'operator') as UserRole,
            functions: (pendingOperator.functions ?? []) as ("SDR" | "CLOSER")[],
          });
        }
      }

      // Achado Codex/cursor[bot] (PR #1137, P1, round 11 e 12): incrementar
      // operatorCount precisa rodar ANTES do deleteById — se falhasse depois
      // do delete, um retry não achava mais o PendingOperator ("Operador
      // pendente não encontrado", allowlist de no-op conhecido) e o
      // contador do manager ficava permanentemente defasado. Guardado por
      // pendingOperator.operatorId (nulo por padrão): se já setado (retry
      // depois de uma finalização anterior), pula tudo de novo. round 12:
      // o increment e o marcador precisam ser atômicos entre si — dois
      // writes sequenciais permitiam um retry duplo-incrementar se o
      // primeiro write tivesse sucesso e o segundo falhasse antes de
      // persistir. finalizeOperatorCreation roda os dois numa transação.
      if (!pendingOperator.operatorId) {
        await this.pendingOperatorRepository.finalizeOperatorCreation(
          pendingOperator.id,
          operator.id,
          manager.id
        );

        console.info('✅ [processOperatorCheckoutPaid] Contador do manager incrementado');
      }

      // 6. Deletar pendingOperator (já foi processado)
      await this.pendingOperatorRepository.deleteById(pendingOperator.id);

      console.info('✅ [processOperatorCheckoutPaid] PendingOperator removido da fila');

      const { emitPurchaseConfirmedNotification } = await import(
        "@/app/api/useCases/backofficeEventNotifier/notifyPurchaseConfirmedSafe"
      );
      await emitPurchaseConfirmedNotification({
        saleOrigin: "operator_checkout",
        saleId: pendingOperator.id,
        paymentId,
        buyerName: manager.fullName || manager.email,
        buyerEmail: manager.email,
        buyerPhone: null,
        planName: `Novo operador (${pendingOperator.name})`,
        amountCents: payment.value != null ? Math.round(Number(payment.value) * 100) : null,
        paymentMethod: payment.billingType ?? "ASAAS",
        provider: "ASAAS",
        confirmedAt: new Date(),
      });

      // 8. Enviar e-mail de convite para operador
      try {
        const emailService = getEmailService();
        const inviteUrl = getFullUrl('/set-password');

        await emailService.sendOperatorInviteEmail({
          operatorName: pendingOperator.name,
          operatorEmail: pendingOperator.email,
          operatorRole: pendingOperator.role,
          managerName: manager.fullName || manager.email,
          inviteUrl,
        });

        console.info('✅ [processOperatorCheckoutPaid] E-mail de convite enviado');
      } catch (emailError) {
        console.warn('⚠️ [processOperatorCheckoutPaid] Erro ao enviar e-mail:', emailError);
        // Não bloqueia o fluxo
      }

      console.info('🎉 [processOperatorCheckoutPaid] Operador criado com sucesso!');

      return new Output(
        true,
        ['Operador criado com sucesso'],
        [],
        {
          operatorId: operator.id,
          operatorEmail: operator.email,
        }
      );

    } catch (error: any) {
      console.error('❌ [processOperatorCheckoutPaid] Erro:', error);

      return new Output(
        false,
        [],
        ['Erro ao processar pagamento do operador'],
        null
      );
    }
  }

  /**
   * Processa webhook quando checkout é pago
   * Ativa a conta do usuário
   *
   * @param account Conta Asaas do evento (E4/T-10.11 — C33): o lookup por
   * asaasSubscriptionId filtra por ela para não ativar/atualizar o profile
   * errado numa colisão de sub_ entre as duas contas.
   */
  async processCheckoutPaid(checkoutId: string, account: AsaasAccountId): Promise<Output> {
    let claimedIntentId: string | null = null
    try {
      console.info('💰 [processCheckoutPaid] Processando pagamento de checkout:', { checkoutId, account });

      // Buscar cobrança no Asaas para obter subscription (C33: a cobrança
      // pertence à conta do evento, não sempre à primary — buscar na conta
      // errada retorna 404 ou, pior, lê o ID de outra conta).
      const asaasClient = createAsaasClient(account);
      const payment = await asaasClient.request(
        `${asaasClient.endpoints.payments}/${checkoutId}`,
        { method: 'GET' }
      );
      if (payment.status && !['RECEIVED', 'RECEIVED_IN_CASH', 'CONFIRMED', 'APPROVED', 'PAID'].includes(payment.status)) {
        return new Output(false, [], ['Pagamento ainda não foi confirmado'], null);
      }

      const externalReference = typeof payment.externalReference === "string" ? payment.externalReference : null
      const isBillingIntentPayment = BillingCheckoutIntentService.isIntentExternalReference(externalReference)
      const intent = isBillingIntentPayment && externalReference
        ? await this.billingCheckoutIntentRepository.findByExternalReference(externalReference, account)
        : null

      if (isBillingIntentPayment && !intent) {
        return new Output(false, [], ["Intenção de checkout não encontrada"], null)
      }
      if (!payment.subscription && !intent) {
        return new Output(false, [], ["Pagamento detached sem intenção autorizada"], null)
      }
      if (intent && intent.status === "subscription_created" && intent.subscriptionId) {
        return new Output(true, ["Pagamento já processado"], [], { subscriptionId: intent.subscriptionId })
      }
      if (intent && intent.status === "subscription_creating") {
        return new Output(true, ["Pagamento já está em processamento"], [], null)
      }
      if (intent) {
        const quoteSnapshot =
          intent.quoteSnapshot && typeof intent.quoteSnapshot === "object" && !Array.isArray(intent.quoteSnapshot)
            ? intent.quoteSnapshot as Record<string, unknown>
            : null
        if (!quoteSnapshot || !intent.quoteHash || hashBillingQuote(quoteSnapshot) !== intent.quoteHash) {
          await this.billingCheckoutIntentRepository.markManualReconciliation(intent.id, "quote_integrity_invalid")
          return new Output(false, [], ["Integridade do quote do checkout inválida"], null)
        }
        if (payment.customer !== intent.asaasCustomerId) {
          await this.billingCheckoutIntentRepository.markManualReconciliation(intent.id, "customer_divergent")
          return new Output(false, [], ["Pagamento não corresponde ao customer autorizado"], null)
        }
        if (intent.expiresAt.getTime() <= Date.now()) {
          await this.billingCheckoutIntentRepository.markManualReconciliation(intent.id, "quote_expired")
          return new Output(false, [], ["Quote do checkout expirado"], null)
        }
        const expectedAmount = intent.amount == null ? null : Number(intent.amount.toString())
        const expectedBillingType = intent.billingType
        if (
          expectedAmount == null ||
          Math.abs(Number(payment.value) - expectedAmount) > 0.005 ||
          payment.billingType !== expectedBillingType
        ) {
          await this.billingCheckoutIntentRepository.markManualReconciliation(intent.id, "payment_quote_divergent")
          return new Output(false, [], ["Pagamento divergente do quote autorizado"], null)
        }
      }

      const profile = intent
        ? await this.profileRepository.findById(intent.profileId)
        : payment.subscription
          ? await this.profileRepository.findByAsaasSubscriptionIdAndAccount(payment.subscription, account)
          : await this.profileRepository.findByAsaasCustomerIdAndAccount(payment.customer, account);

      if (!profile) {
        return new Output(
          false,
          [],
          ['Usuário não encontrado para esta assinatura'],
          null
        );
      }

      if (intent) {
        const claimed = await this.billingCheckoutIntentRepository.claimSubscriptionCreation(intent.id)
        if (!claimed) {
          const current = await this.billingCheckoutIntentRepository.findByExternalReference(intent.externalReference, account)
          if (current?.status === "subscription_created" && current.subscriptionId) {
            return new Output(true, ["Pagamento já processado"], [], { subscriptionId: current.subscriptionId })
          }
          return new Output(true, ["Pagamento já está em processamento"], [], null)
        }
        claimedIntentId = intent.id
      }

      let subscriptionId = payment.subscription as string | undefined;
      if (!subscriptionId) {
        subscriptionId = await this.createSubscriptionAfterDetachedCheckout(
          payment,
          profile,
          account,
          intent
            ? {
                amount: Number(intent.amount),
                billingType: intent.billingType ?? "",
                externalReference: `${intent.externalReference}:subscription`,
              }
            : undefined,
        );
        await this.profileRepository.updateSubscriptionAfterCheckout({
          profileId: profile.id,
          subscriptionId,
          account,
          cycle: "MONTHLY",
          startDate: new Date(),
          nextDueDate: addMonthsInTz(new Date(), 1, resolveTimezone(profile.timezone)),
        });
      }

      const wasAlreadyActive = profile.subscriptionStatus === "active" && !intent;

      // Atualizar status da assinatura para ativa
      await this.profileRepository.activateSubscription(profile.id);

      if (intent) await this.billingCheckoutIntentRepository.markSubscriptionCreated(intent.id, subscriptionId)

      invalidateAccountAccessStatusCache({ accountMasterId: profile.id });

      console.info('✅ [processCheckoutPaid] Assinatura ativada para:', profile.email);

      const { emitPurchaseConfirmedNotification } = await import(
        "@/app/api/useCases/backofficeEventNotifier/notifyPurchaseConfirmedSafe"
      );
      await emitPurchaseConfirmedNotification({
        saleOrigin: wasAlreadyActive ? "subscription_renewal" : "self_checkout",
        saleId: subscriptionId || profile.id,
        paymentId: payment.id || checkoutId,
        buyerName: profile.fullName || profile.email,
        buyerEmail: profile.email,
        buyerPhone: profile.phone ?? null,
        planName: wasAlreadyActive ? "Renovação Corretor Studio" : "Assinatura Corretor Studio",
        amountCents: payment.value != null ? Math.round(Number(payment.value) * 100) : null,
        paymentMethod: payment.billingType ?? "ASAAS",
        provider: "ASAAS",
        confirmedAt: new Date(),
      });

      // Enviar e-mail de boas-vindas
      try {
        const emailService = getEmailService();
        const loginUrl = getFullUrl('/sign-in');

        await emailService.sendWelcomeEmail({
          userName: profile.fullName || profile.email,
          userEmail: profile.email,
          loginUrl,
        });

        console.info('✅ [processCheckoutPaid] E-mail de boas-vindas enviado para:', profile.email);
      } catch (emailError) {
        console.error('⚠️ [processCheckoutPaid] Erro ao enviar e-mail de boas-vindas:', emailError);
        // Não bloqueia o fluxo principal
      }

      return new Output(
        true,
        ['Assinatura ativada com sucesso'],
        [],
        { supabaseId: profile.supabaseId }
      );

    } catch (error: any) {
      console.error('❌ [processCheckoutPaid] Erro:', error);

      if (claimedIntentId) {
        try {
          await this.billingCheckoutIntentRepository.releaseSubscriptionCreation(claimedIntentId)
        } catch (releaseError) {
          console.error('❌ [processCheckoutPaid] Falha ao liberar claim da assinatura:', releaseError)
        }
      }

      return new Output(
        false,
        [],
        ['Erro ao processar pagamento'],
        null
      );
    }
  }

  private async createSubscriptionAfterDetachedCheckout(
    payment: { id: string; customer: string; value?: number; billingType?: string; externalReference?: string },
    profile: { id: string; timezone?: string | null },
    account: AsaasAccountId,
    quote?: { amount: number; billingType: string; externalReference: string },
  ): Promise<string> {
    const method: BillingPriceMethod = payment.billingType === "PIX" ? "PIX" : "CREDIT_CARD";
    const expectedValue = quote?.amount ?? await this.billingPriceResolver.resolvePrice({
      featureSlug: "crm",
      cycle: "monthly",
      method,
    });
    if (expectedValue == null || payment.value == null || Math.abs(Number(payment.value) - expectedValue) > 0.005) {
      throw new Error("Pagamento confirmado com preço divergente do catálogo");
    }

    const externalReference = quote?.externalReference ?? `checkout:${payment.id}:crm-subscription`;
    const client = createAsaasClient(account);
    const existingResponse = await client.request(
      `${client.endpoints.subscriptions}?externalReference=${encodeURIComponent(externalReference)}`,
      { method: "GET" },
    );
    const existingSubscriptions = Array.isArray(existingResponse?.data) ? existingResponse.data : [];
    if (existingSubscriptions.length > 1) {
      throw new Error("Mais de uma assinatura foi encontrada para o checkout confirmado");
    }
    const existing = existingSubscriptions[0];
    if (existing) {
      if (
        existing.customer !== payment.customer ||
        existing.status !== "ACTIVE" ||
        Math.abs(Number(existing.value) - expectedValue) > 0.005 ||
        existing.cycle !== "MONTHLY"
      ) {
        throw new Error("Assinatura do checkout reconciliada com dados divergentes");
      }
      return existing.id;
    }

    const nextDueDate = addMonthsInTz(new Date(), 1, resolveTimezone(profile.timezone));
    const created = await AsaasSubscriptionService.createSubscription({
      customer: payment.customer,
      billingType: method,
      value: expectedValue,
      cycle: "MONTHLY",
      nextDueDate: formatIntimezone(nextDueDate, "yyyy-MM-dd", resolveTimezone(profile.timezone)),
      externalReference,
    }, account);
    if (
      created.data.customer !== payment.customer ||
      created.data.status !== "ACTIVE" ||
      Math.abs(Number(created.data.value) - expectedValue) > 0.005 ||
      created.data.cycle !== "MONTHLY"
    ) {
      throw new Error("Assinatura criada para o checkout retornou dados divergentes");
    }
    return created.subscriptionId;
  }
}

export const checkoutAsaasUseCase = new CheckoutAsaasUseCase();
