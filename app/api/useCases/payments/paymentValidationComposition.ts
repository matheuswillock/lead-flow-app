import { PaymentRepository } from "@/app/api/infra/data/repositories/payment/PaymentRepository";
import { PaymentValidationService } from "@/app/api/services/PaymentValidation/PaymentValidationService";
import { PaymentValidationUseCase } from "./PaymentValidationUseCase";

export function createPaymentValidationUseCase(): PaymentValidationUseCase {
  return new PaymentValidationUseCase(new PaymentValidationService(new PaymentRepository()));
}
