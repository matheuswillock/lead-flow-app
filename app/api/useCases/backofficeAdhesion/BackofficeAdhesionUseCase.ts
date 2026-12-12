import type { BackofficeAdhesionStatus } from "@prisma/client"
import { backofficeShortLinkService } from "@/app/api/services/Backoffice/backofficeShortLink/BackofficeShortLinkService"
import { Output } from "@/lib/output"
import {
  LEDGER_ADHESION_CHECKOUT_MISMATCH_MESSAGE,
  CARD_INVALID_INSTALLMENTS_PUBLIC_MESSAGE,
  AsaasPaymentCancellationError,
  backofficeAdhesionService,
  BackofficeAdhesionService,
  PIX_PENDING_SWITCH_BLOCKED_MESSAGE,
} from "@/app/api/services/backofficeAdhesion/BackofficeAdhesionService"
import {
  CARD_PROCESSING_MESSAGE,
  CARD_REFUSED_MESSAGE,
  CARD_UNCONFIRMED_MESSAGE,
  INCOMPLETE_PAYER_MESSAGE,
  INVALID_AMOUNT_MESSAGE,
  PAYER_MISMATCH_MESSAGE,
  PIX_UNAVAILABLE_MESSAGE,
} from "@/app/api/services/backofficeAdhesion/BackofficeAdhesionPixPaymentService"
import { PaymentMethodUnavailableError } from "@/lib/payment-methods/availability"
import type {
  BackofficeAdhesionCardCheckoutInput,
  BackofficeAdhesionCheckoutInput,
  BackofficeAdhesionCreateInput,
  BackofficeAdhesionPaymentWebhookInput,
  BackofficeAdhesionPixCheckoutRequest,
  BackofficeAdhesionUpdateInput,
  IBackofficeAdhesionService,
} from "@/app/api/services/backofficeAdhesion/IBackofficeAdhesionService"
import type { IBackofficeAdhesionUseCase } from "./IBackofficeAdhesionUseCase"
import type { AsaasAccountId } from "@/lib/asaas"
import {
  backofficeSponsorAuthorizationService,
} from "@/app/api/services/backofficeSponsorAuthorization/BackofficeSponsorAuthorizationService"
import type { IBackofficeSponsorAuthorizationService } from "@/app/api/services/backofficeSponsorAuthorization/IBackofficeSponsorAuthorizationService"

export const BACKOFFICE_ADHESION_STATUS_VALUES = [
  "pending",
  "paid",
  "overdue",
  "expired",
  "canceled",
] as const

export type BackofficeAdhesionStatusValue = (typeof BACKOFFICE_ADHESION_STATUS_VALUES)[number]

export function isBackofficeAdhesionStatusValue(
  value: unknown
): value is BackofficeAdhesionStatusValue {
  return (
    typeof value === "string" &&
    (BACKOFFICE_ADHESION_STATUS_VALUES as readonly string[]).includes(value)
  )
}

/**
 * Copy de negócio que `BackofficeAdhesionService`/`BackofficeAdhesionUseCase` lançam
 * deliberadamente como `Error` com mensagem pronta para o usuário final do backoffice.
 *
 * `BackofficeAdhesionsRequestError` (client, `BackofficeAdhesionsService.ts`) estende
 * `ApiRequestError` — e `toUserToastMessage` deixa qualquer `ApiRequestError` passar
 * intacto para o toast, pulando o filtro de sinal técnico (`hasTechnicalErrorSignal`).
 * Sem este allowlist, uma falha inesperada de Prisma/Supabase Admin/SDK do Asaas que
 * escapasse do try/catch destes métodos chegaria crua ao usuário — achado P2 do
 * PR #1203, thread PRRT_kwDOPrEc6s6jyVkp: "Keep untrusted backend errors out of
 * user toasts".
 *
 * Mensagem fora deste conjunto (driver, provider, exceção inesperada) é substituída
 * pelo fallback genérico do próprio método via `getSafeErrorMessage` — nunca repassada
 * crua. Isso é intencionalmente conservador: uma copy de negócio legítima mas rara,
 * fora do allowlist, degrada para o fallback genérico em vez de vazar; o allowlist só
 * cresce quando o método realmente precisa que aquela mensagem específica chegue ao
 * usuário.
 */
const KNOWN_SAFE_ADHESION_ERROR_MESSAGES = new Set([
  // create / update — validação comercial (normalizeCommercialInput)
  "Nome completo deve ter pelo menos 2 caracteres",
  "Celular deve conter 10 ou 11 dígitos",
  "E-mail inválido",
  "CPF/CNPJ inválido",
  "E-mail é obrigatório para pagamento por fora",
  "CPF/CNPJ inválido para pagamento por fora",
  // create — elegibilidade de lead / conta / guest
  "Lead não está elegível para nova adesão",
  "Lead já possui uma adesão vinculada",
  "Já existe uma conta cadastrada com este e-mail",
  "E-mail é obrigatório para conta Convidado",
  // create — Member PRO
  "Data de expiração do acesso Member PRO inválida",
  // create — patrocinador
  "Patrocinador não autorizado",
  "Patrocinador inválido",
  // update / resend / resendInvite / getPendingInvoiceUrls / getPublicUrl /
  // deletePending — estado da adesão
  "Adesão não encontrada",
  "Adesões pagas não podem ser editadas",
  "Adesões pagas não podem ser reenviadas",
  "Somente adesões pendentes podem ser excluídas",
  "Não foi possível excluir a adesão pendente",
  "Assinatura já ativada. Use o link de fatura das parcelas pendentes para cobrança.",
  "Convite disponível apenas após ativação da conta ou pagamento externo",
  "Adesão sem e-mail para reenvio de convite",
  "Adesão paga sem e-mail para envio de convite",
  "Checkout de fatura disponível apenas para assinaturas já ativadas",
  "Não há parcelas pendentes para cobrança",
  "Cliente Asaas não configurado para esta adesão",
  "E-mail não configurado para esta adesão",
  "Nenhuma fatura pendente com link de pagamento disponível",
  "Link não disponível. Reenvie a adesão para gerar um novo link.",
  "Link expirado. Reenvie a adesão para gerar um novo link.",
])

/**
 * Copy de negócio "template" de `create`/`update` (via `getProductForAdhesion` e
 * `resolvePrices` em `BackofficeAdhesionService`) — a interpolação é sempre um slug
 * de produto interno (`CRM_PRODUCT_SLUG`, `EXTRA_TEAM_PRODUCT_SLUG`,
 * `EXTRA_USER_PRODUCT_SLUG`) ou um `BackofficeAdhesionBillingCycle` (enum fechado),
 * nunca texto livre vindo do usuário — por isso são seguras mesmo sem match exato
 * de string. `Set.has` não serve aqui porque o valor interpolado varia.
 */
const KNOWN_SAFE_ADHESION_ERROR_PATTERNS: readonly RegExp[] = [
  /^Produto obrigatório indisponível: .+$/,
  /^Variante de produto inválida para .+$/,
  /^O ciclo .+ não está disponível na precificação selecionada$/,
  /^Times adicionais não estão disponíveis para o ciclo .+$/,
  /^Usuários adicionais não estão disponíveis para o ciclo .+$/,
]

const ASAAS_CANCELLATION_PUBLIC_MESSAGE =
  "Não foi possível trocar a forma de pagamento agora. " +
  "A cobrança anterior ainda está sendo encerrada — fale com o suporte antes de pagar, " +
  "para não correr o risco de pagar duas vezes."

/** Copy de negócio do PIX público que pode chegar ao cliente que está pagando. */
const KNOWN_SAFE_PIX_CHECKOUT_ERROR_MESSAGES = new Set([
  "Nome completo inválido",
  "E-mail inválido",
  "Telefone inválido",
  "CPF/CNPJ inválido",
  "Já existe uma conta cadastrada com este e-mail",
  "Assinatura já ativada. Use o link de fatura das parcelas pendentes para pagamento.",
  PIX_PENDING_SWITCH_BLOCKED_MESSAGE,
  LEDGER_ADHESION_CHECKOUT_MISMATCH_MESSAGE,
  PIX_UNAVAILABLE_MESSAGE,
  INCOMPLETE_PAYER_MESSAGE,
  INVALID_AMOUNT_MESSAGE,
  PAYER_MISMATCH_MESSAGE,
])

/** Copy do cartão público que pode chegar ao cliente; qualquer outra falha vira a recusa genérica. */
const KNOWN_SAFE_CARD_CHECKOUT_ERROR_MESSAGES = new Set([
  CARD_REFUSED_MESSAGE,
  CARD_UNCONFIRMED_MESSAGE,
  CARD_PROCESSING_MESSAGE,
  CARD_INVALID_INSTALLMENTS_PUBLIC_MESSAGE,
  "Nome completo inválido",
  "E-mail inválido",
  "Telefone inválido",
  "CPF/CNPJ inválido",
  "Já existe uma conta cadastrada com este e-mail",
  "Assinatura já ativada. Use o link de fatura das parcelas pendentes para pagamento.",
  PIX_PENDING_SWITCH_BLOCKED_MESSAGE,
  LEDGER_ADHESION_CHECKOUT_MISMATCH_MESSAGE,
  INCOMPLETE_PAYER_MESSAGE,
  INVALID_AMOUNT_MESSAGE,
  "Já existe um PIX aguardando pagamento. Pague-o ou aguarde o vencimento para trocar a forma de pagamento.",
])

function isKnownSafePixCheckoutError(error: unknown): boolean {
  return error instanceof Error && KNOWN_SAFE_PIX_CHECKOUT_ERROR_MESSAGES.has(error.message)
}

function validateMemberProAccessExpiresAt(accessExpiresAt: string | null | undefined): void {
  if (!accessExpiresAt) return
  if (Number.isNaN(new Date(accessExpiresAt).getTime())) {
    throw new Error("Data de expiração do acesso Member PRO inválida")
  }
}

function isKnownSafeAdhesionError(error: unknown): boolean {
  if (!(error instanceof Error)) return false
  return (
    error instanceof PaymentMethodUnavailableError ||
    KNOWN_SAFE_ADHESION_ERROR_MESSAGES.has(error.message) ||
    KNOWN_SAFE_ADHESION_ERROR_PATTERNS.some((pattern) => pattern.test(error.message))
  )
}

/**
 * Só repassa `error.message` ao usuário quando ela está no allowlist de copy de
 * negócio conhecida (`KNOWN_SAFE_ADHESION_ERROR_MESSAGES`). Qualquer outra coisa —
 * driver, provider, exceção inesperada — vira o fallback genérico do próprio método.
 */
function getSafeErrorMessage(error: unknown, fallback: string): string {
  return isKnownSafeAdhesionError(error) ? (error as Error).message : fallback
}

export class BackofficeAdhesionUseCase implements IBackofficeAdhesionUseCase {
  constructor(
    private readonly service: IBackofficeAdhesionService = new BackofficeAdhesionService(),
    private readonly sponsorAuthorization: IBackofficeSponsorAuthorizationService = backofficeSponsorAuthorizationService
  ) {}

  async list(input: {
    page: number
    pageSize: number
    status?: BackofficeAdhesionStatus
    query?: string
  }): Promise<Output> {
    try {
      const result = await this.service.list(input)
      return new Output(true, ["Adesões listadas com sucesso"], [], result)
    } catch (error) {
      console.error("[BackofficeAdhesionUseCase][list]", error)
      return new Output(false, [], ["Erro ao listar adesões"], null)
    }
  }

  async getOptions(): Promise<Output> {
    try {
      const result = await this.service.getOptions()
      return new Output(true, ["Opções de adesão carregadas com sucesso"], [], result)
    } catch (error) {
      console.error("[BackofficeAdhesionUseCase][getOptions]", error)
      return new Output(false, [], ["Erro ao carregar opções de adesão"], null)
    }
  }

  async create(
    input: BackofficeAdhesionCreateInput,
    createdByBackofficeUserId: string | null
  ): Promise<Output> {
    try {
      if (input.userType === "member_pro") {
        validateMemberProAccessExpiresAt(input.accessExpiresAt)
      }

      if (input.userType === "associate" || input.userType === "guest") {
        if (!input.sponsorMasterId) {
          return new Output(false, [], ["Selecione o patrocinador da conta"], null)
        }

        const sponsorAuth = await this.sponsorAuthorization.assertAuthorizedSponsor(input.sponsorMasterId)
        if (!sponsorAuth.isAuthorized) {
          return new Output(
            false,
            [],
            [sponsorAuth.errorMessage ?? "Patrocinador não autorizado"],
            null
          )
        }
      }

      const result = await this.service.create(input, createdByBackofficeUserId)
      const publicUrl =
        result.publicUrl && result.expiresAt
          ? await backofficeShortLinkService.getOrCreate({
              targetUrl: result.publicUrl,
              expiresAt: new Date(result.expiresAt),
            })
          : result.publicUrl
      return new Output(true, ["Nova adesão gerada com sucesso"], [], { ...result, publicUrl })
    } catch (error) {
      if (!isKnownSafeAdhesionError(error)) {
        console.error("[BackofficeAdhesionUseCase][create]", error)
      }
      return new Output(
        false,
        [],
        [getSafeErrorMessage(error, "Erro ao gerar adesão")],
        null
      )
    }
  }

  async update(id: string, input: BackofficeAdhesionUpdateInput): Promise<Output> {
    try {
      const result = await this.service.update(id, input)
      return new Output(true, ["Adesão atualizada com sucesso"], [], result)
    } catch (error) {
      if (!isKnownSafeAdhesionError(error)) {
        console.error("[BackofficeAdhesionUseCase][update]", error)
      }
      return new Output(
        false,
        [],
        [getSafeErrorMessage(error, "Erro ao atualizar adesão")],
        null
      )
    }
  }

  async deletePending(id: string): Promise<Output> {
    try {
      await this.service.deletePending(id)
      return new Output(true, ["Adesão excluída com sucesso"], [], { deleted: true })
    } catch (error) {
      if (!isKnownSafeAdhesionError(error)) {
        console.error("[BackofficeAdhesionUseCase][deletePending]", error)
      }
      return new Output(false, [], [getSafeErrorMessage(error, "Erro ao excluir adesão")], null)
    }
  }

  async resend(id: string): Promise<Output> {
    try {
      const result = await this.service.resend(id)
      const publicUrl = result.publicUrl
        ? await backofficeShortLinkService.getOrCreate({
            targetUrl: result.publicUrl,
            expiresAt: new Date(result.expiresAt),
          })
        : result.publicUrl
      return new Output(true, ["Link de adesão gerado com sucesso"], [], { ...result, publicUrl })
    } catch (error) {
      if (!isKnownSafeAdhesionError(error)) {
        console.error("[BackofficeAdhesionUseCase][resend]", error)
      }
      return new Output(
        false,
        [],
        [getSafeErrorMessage(error, "Erro ao reenviar adesão")],
        null
      )
    }
  }

  async resendInvite(id: string): Promise<Output> {
    try {
      const result = await this.service.resendInvite(id)
      return new Output(true, ["Convite reenviado com sucesso"], [], result)
    } catch (error) {
      if (!isKnownSafeAdhesionError(error)) {
        console.error("[BackofficeAdhesionUseCase][resendInvite]", error)
      }
      return new Output(
        false,
        [],
        [getSafeErrorMessage(error, "Erro ao reenviar convite")],
        null
      )
    }
  }

  async getPendingInvoiceUrls(id: string): Promise<Output> {
    try {
      const result = await this.service.getPendingInvoiceUrls(id)
      return new Output(true, [], [], result)
    } catch (error) {
      if (!isKnownSafeAdhesionError(error)) {
        console.error("[BackofficeAdhesionUseCase][getPendingInvoiceUrls]", error)
      }
      return new Output(
        false,
        [],
        [getSafeErrorMessage(error, "Erro ao obter link de fatura")],
        null
      )
    }
  }

  async getPublicUrl(id: string): Promise<Output> {
    try {
      const result = await this.service.getPublicUrl(id)
      const publicUrl = await backofficeShortLinkService.getOrCreate({
        targetUrl: result.publicUrl,
        expiresAt: new Date(result.expiresAt),
      })
      return new Output(true, [], [], { ...result, publicUrl })
    } catch (error) {
      if (!isKnownSafeAdhesionError(error)) {
        console.error("[BackofficeAdhesionUseCase][getPublicUrl]", error)
      }
      return new Output(false, [], [getSafeErrorMessage(error, "Erro ao copiar link")], null)
    }
  }

  async getPublicDetails(token: string): Promise<Output> {
    try {
      const result = await this.service.getPublicDetails(token)
      if ("tokenStatus" in result) {
        return new Output(false, [], [`Token inválido: ${result.tokenStatus}`], result)
      }
      return new Output(true, [], [], result)
    } catch (error) {
      console.error("[BackofficeAdhesionUseCase][getPublicDetails]", error)
      return new Output(false, [], ["Erro ao carregar adesão"], null)
    }
  }

  async updatePublicExtras(
    token: string,
    input: { extraUsers: number; extraTeams: number }
  ): Promise<Output> {
    try {
      const result = await this.service.updatePublicExtras(token, input)
      if ("tokenStatus" in result) {
        return new Output(false, [], [`Token inválido: ${result.tokenStatus}`], result)
      }
      return new Output(true, [], [], result)
    } catch (error) {
      console.error("[BackofficeAdhesionUseCase][updatePublicExtras]", error)
      return new Output(
        false,
        [],
        [error instanceof Error ? error.message : "Erro ao atualizar os adicionais"],
        null
      )
    }
  }

  async createCheckout(
    token: string,
    input: BackofficeAdhesionCheckoutInput
  ): Promise<Output> {
    try {
      const result = await this.service.createCheckout(token, input)
      if ("tokenStatus" in result) {
        return new Output(false, [], [`Token inválido: ${result.tokenStatus}`], result)
      }
      return new Output(true, ["Pagamento gerado com sucesso"], [], result)
    } catch (error) {
      console.error("[BackofficeAdhesionUseCase][createCheckout]", error)
      // `createCheckout` é a rota pública do token de adesão: o leitor deste
      // toast é o cliente pagando, não o operador. A copy operacional do DA5
      // (painel Asaas, ledger de migração, id de cobrança) só faz sentido no
      // log acima — ver `AsaasPaymentCancellationError`.
      if (error instanceof AsaasPaymentCancellationError) {
        return new Output(false, [], [ASAAS_CANCELLATION_PUBLIC_MESSAGE], null)
      }
      return new Output(
        false,
        [],
        [error instanceof Error ? error.message : "Erro ao gerar pagamento"],
        null
      )
    }
  }

  async createPixCheckout(
    token: string,
    input: BackofficeAdhesionPixCheckoutRequest,
    idempotencyKey: string
  ): Promise<Output> {
    try {
      if (!idempotencyKey.trim()) {
        return new Output(false, [], ["Idempotency key é obrigatória"], null)
      }
      const result = await this.service.createPixCheckout(token, input, idempotencyKey.trim())
      if ("tokenStatus" in result) {
        return new Output(false, [], [`Token inválido: ${result.tokenStatus}`], result)
      }
      return new Output(true, ["PIX gerado com sucesso"], [], result)
    } catch (error) {
      if (!isKnownSafePixCheckoutError(error)) {
        console.error("[BackofficeAdhesionUseCase][createPixCheckout]", error)
      }
      if (error instanceof AsaasPaymentCancellationError) {
        return new Output(false, [], [ASAAS_CANCELLATION_PUBLIC_MESSAGE], null)
      }
      return new Output(
        false,
        [],
        [isKnownSafePixCheckoutError(error) ? (error as Error).message : PIX_UNAVAILABLE_MESSAGE],
        null
      )
    }
  }

  async createCardCheckout(
    token: string,
    input: BackofficeAdhesionCardCheckoutInput,
    idempotencyKey: string
  ): Promise<Output> {
    try {
      if (!idempotencyKey.trim()) {
        return new Output(false, [], ["Idempotency key é obrigatória"], null)
      }
      const result = await this.service.createCardCheckout(token, input, idempotencyKey.trim())
      if ("tokenStatus" in result) {
        return new Output(false, [], [`Token inválido: ${result.tokenStatus}`], result)
      }
      return new Output(true, ["Pagamento no cartão registrado"], [], result)
    } catch (error) {
      if (error instanceof PaymentMethodUnavailableError) {
        return new Output(false, [], [error.message], null)
      }
      const safe = error instanceof Error && KNOWN_SAFE_CARD_CHECKOUT_ERROR_MESSAGES.has(error.message)
      // Sem detalhe do provider nem dados do cartão no log: só o nome do erro.
      console.error("[BackofficeAdhesionUseCase][createCardCheckout]", error instanceof Error ? error.name : "erro")
      return new Output(false, [], [safe ? (error as Error).message : CARD_REFUSED_MESSAGE], null)
    }
  }

  async getPaymentStatus(token: string, options?: { sync?: boolean }): Promise<Output> {
    try {
      const result = await this.service.getPaymentStatus(token, options)
      if ("tokenStatus" in result) {
        return new Output(false, [], [`Token inválido: ${result.tokenStatus}`], result)
      }
      return new Output(true, [], [], result)
    } catch (error) {
      console.error("[BackofficeAdhesionUseCase][getPaymentStatus]", error)
      return new Output(false, [], ["Erro ao verificar pagamento"], null)
    }
  }

  async processPaymentWebhook(
    event: string,
    payment: BackofficeAdhesionPaymentWebhookInput,
    account: AsaasAccountId,
    options?: { deferEmailDelivery?: boolean }
  ): Promise<Output> {
    try {
      const result = await this.service.processPaymentWebhook(event, payment, account, options)
      return new Output(true, [], [], result)
    } catch (error) {
      console.error("[BackofficeAdhesionUseCase][processPaymentWebhook]", error)
      return new Output(false, [], ["Erro ao processar webhook de adesão"], null)
    }
  }
}

export const backofficeAdhesionUseCase = new BackofficeAdhesionUseCase(
  backofficeAdhesionService
)
