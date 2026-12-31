// app/api/useCases/payments/PaymentValidationUseCase.ts

import { Output } from "@/lib/output";
import {
  IPaymentValidationUseCase,
  ValidatePaymentDTO,
  ProcessWebhookDTO,
} from './IPaymentValidationUseCase';
import {
  IPaymentValidationService,
  PaymentValidationResult,
} from '../../services/PaymentValidation/IPaymentValidationService';

/** A quem pertence um evento do provedor antigo, nos ids dele. */
export type LegacyChargeOwner = {
  recurrenceId: string | null;
  customerId: string | null;
  accountContext: string;
};

export type RecurrenceHandoverReader = {
  /** Recorrência cuja emissão o repasse no vencimento já parou (decisão 27). */
  isHandedOver(recurrenceId: string, accountContext: string): Promise<boolean>;
  /** A conta dona do evento já paga por um provedor do roteador. */
  isOwnedByActiveProvider(owner: LegacyChargeOwner): Promise<boolean>;
};

async function loadLegacyRecurrenceRepository() {
  const { legacyRecurrenceCutoverRepository } = await import(
    "@/app/api/useCases/providerRenewal/legacyRecurrenceCutoverStore"
  );
  return legacyRecurrenceCutoverRepository;
}

const defaultHandoverReader: RecurrenceHandoverReader = {
  async isHandedOver(recurrenceId, accountContext) {
    return (await loadLegacyRecurrenceRepository()).isHandedOver(recurrenceId, accountContext);
  },
  async isOwnedByActiveProvider(owner) {
    return (await loadLegacyRecurrenceRepository()).isOwnedByActiveProvider(owner);
  },
};

const readId = (value: unknown): string | null =>
  typeof value === "string" && value.length > 0 ? value : null;

export class PaymentValidationUseCase implements IPaymentValidationUseCase {
  constructor(
    private paymentValidationService: IPaymentValidationService,
    private handoverReader: RecurrenceHandoverReader = defaultHandoverReader,
  ) {}

  /**
   * Evento do provedor antigo que não pode mudar o status da conta: o de uma recorrência já
   * repassada (a parada foi pedida pelo próprio repasse), ou o status/atraso de uma conta que já
   * paga por um provedor do roteador, cujo período pago é quem decide. Pagamento recebido e
   * estorno seguem o fluxo normal.
   */
  private async shouldPreserveLocalStatus(dto: ProcessWebhookDTO): Promise<boolean> {
    const payload = dto.payment as { id?: unknown; subscription?: unknown; customer?: unknown; status?: unknown };
    const isRecurrenceEvent = dto.event.startsWith("SUBSCRIPTION_");
    const isOverdueEvent = dto.event === "PAYMENT_OVERDUE" || payload.status === "OVERDUE";
    if (!isRecurrenceEvent && !isOverdueEvent) return false;

    const recurrenceId = readId(isRecurrenceEvent ? payload.id : payload.subscription);
    if (isRecurrenceEvent && recurrenceId && (await this.handoverReader.isHandedOver(recurrenceId, dto.account))) {
      return true;
    }
    return this.handoverReader.isOwnedByActiveProvider({
      recurrenceId,
      customerId: readId(payload.customer),
      accountContext: dto.account,
    });
  }

  private createOutput(
    result: PaymentValidationResult,
    successMessage: string,
    errorMessage: string,
  ): Output {
    if (!result.success) {
      return new Output(false, [], [result.message || errorMessage], result);
    }

    return new Output(true, [result.message || successMessage], [], result);
  }

  async validatePayment(dto: ValidatePaymentDTO): Promise<Output> {
    console.info('[PaymentValidationUseCase] Validando pagamento...');

    if (!dto.paymentId) {
      return new Output(false, [], ['Payment ID é obrigatório'], null);
    }

    try {
      const result = await this.paymentValidationService.validatePayment(
        dto.paymentId
      );

      return this.createOutput(
        result,
        'Validação de pagamento concluída',
        'Erro ao validar pagamento',
      );
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Erro ao validar pagamento';

      console.error('[PaymentValidationUseCase] Erro ao validar pagamento:', error);

      return new Output(false, [], [message], null);
    }
  }

  async processWebhook(dto: ProcessWebhookDTO): Promise<Output> {
    console.info(`[PaymentValidationUseCase] Processando webhook: ${dto.event}`);

    if (!dto.event || !dto.payment) {
      return new Output(false, [], ['Dados do webhook inválidos'], null);
    }

    try {
      if (await this.shouldPreserveLocalStatus(dto)) {
        const message = 'Conta segue por outro provedor: status local preservado';
        console.info(`[PaymentValidationUseCase] ${message}`, { event: dto.event });
        const result: PaymentValidationResult = { success: true, isPaid: false, message, localStatusPreserved: true };
        return new Output(true, [message], [], result);
      }

      const result = await this.paymentValidationService.processWebhook(
        dto.event,
        dto.payment,
        dto.account
      );

      return this.createOutput(
        result,
        'Webhook processado com sucesso',
        'Erro ao processar webhook',
      );
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Erro ao processar webhook';

      console.error('[PaymentValidationUseCase] Erro ao processar webhook:', error);

      return new Output(false, [], [message], null);
    }
  }
}
