import type { AddOnCheckoutData, AddOnCheckoutSubmitInput, PaymentStatus } from "../context/AddOnCheckoutTypes";

import type { PlatformPixPaymentData } from "../utils/platformPixPayment";

export interface IAddOnCheckoutService {
  fetchCheckoutData(pendingActionId: string): Promise<AddOnCheckoutData>;
  updateBillingType(pendingActionId: string, billingType: "PIX" | "CREDIT_CARD"): Promise<void>;
  updatePlatformAddonMonths(purchaseId: string, months: number): Promise<AddOnCheckoutData>;
  createPayment(pendingActionId: string, input: AddOnCheckoutSubmitInput): Promise<any>;
  createPlatformPixPayment(purchaseId: string, input: AddOnCheckoutSubmitInput): Promise<PlatformPixPaymentData>;
  createPlatformCardPayment(purchaseId: string, input: AddOnCheckoutSubmitInput): Promise<PlatformPixPaymentData>;
  checkPaymentStatus(pendingActionId: string): Promise<PaymentStatus>;
}
