import { BackofficePaymentRepository } from "@/app/api/infra/data/repositories/backoffice/PaymentRepository/BackofficePaymentRepository"
import { BackofficeClientRepository } from "@/app/api/infra/data/repositories/backoffice/ClientRepository/BackofficeClientRepository"
import { BackofficePaymentUseCase } from "./BackofficePaymentUseCase"

/** Monta o caso de uso da cobrança avulsa com os repositórios de produção. */
export function createBackofficePaymentUseCase(): BackofficePaymentUseCase {
  return new BackofficePaymentUseCase(new BackofficePaymentRepository(), new BackofficeClientRepository())
}
