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

/** Recorrência cuja emissão o repasse no vencimento já parou (decisão 27). */
export type RecurrenceHandoverReader = {
  isHandedOver(recurrenceId: string, accountContext: string): Promise<boolean>;
};

const defaultHandoverReader: RecurrenceHandoverReader = {
  async isHandedOver(recurrenceId, accountContext) {
    const { legacyRecurrenceCutoverRepository } = await import(
      "@/app/api/useCases/providerRenewal/legacyRecurrenceCutoverComposition"
    );
    return legacyRecurrenceCutoverRepository.isHandedOver(recurrenceId, accountContext);
  },
};

export class PaymentValidationUseCase implements IPaymentValidationUseCase {
  constructor(
    private paymentValidationService: IPaymentValidationService,
    private handoverReader: RecurrenceHandoverReader = defaultHandoverReader,
  ) {}

  /**
   * Evento de status de uma recorrência já repassada: a parada foi pedida pelo próprio repasse e
   * a conta segue pelo provedor ativo, então "inativada" ou "removida" não pode suspender nem
   * cancelar a conta.
   */
  private async isHandedOverRecurrenceEvent(dto: ProcessWebhookDTO): Promise<boolean> {
    if (!dto.event.startsWith("SUBSCRIPTION_")) return false;
    const recurrenceId = (dto.payment as { id?: unknown }).id;
    if (typeof recurrenceId !== "string" || recurrenceId.length === 0) return false;
    return this.handoverReader.isHandedOver(recurrenceId, dto.account);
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
      if (await this.isHandedOverRecurrenceEvent(dto)) {
        console.info('[PaymentValidationUseCase] recorrência repassada: status local preservado', { event: dto.event });
        return new Output(
          true,
          ['Recorrência repassada: status local preservado'],
          [],
          { success: true, isPaid: false, message: 'Recorrência repassada: status local preservado' },
        );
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
