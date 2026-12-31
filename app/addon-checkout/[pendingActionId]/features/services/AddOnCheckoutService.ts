import type { AddOnCheckoutData, AddOnCheckoutSubmitInput, PaymentStatus } from "../context/AddOnCheckoutTypes";
import type { IAddOnCheckoutService } from "./IAddOnCheckoutService";
import { API_CLIENT_BASE } from "@/lib/route-map";
import { ApiRequestError } from "@/lib/http/api-request-error";
import {
  mapStartedPixPaymentToPaymentData,
  rememberPixExpiry,
  resolvePixIdempotencyKey,
  type KeyValueStorage,
  type PlatformPixPaymentData,
  type StartedPixPaymentResult,
} from "../utils/platformPixPayment";
import {
  mapPlatformPurchaseToCheckoutData,
  type PlatformCheckoutApiResult,
} from "../utils/mapPlatformPurchaseToCheckoutData";

const memoryFallbackStorage = createMemoryStorage()

function createMemoryStorage(): KeyValueStorage {
  const data = new Map<string, string>()
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
  }
}

function getBrowserSessionStorage(): KeyValueStorage {
  try {
    return window.sessionStorage
  } catch {
    return memoryFallbackStorage
  }
}

export class AddOnCheckoutServiceImpl implements IAddOnCheckoutService {
  constructor(
    private readonly getStorage: () => KeyValueStorage = getBrowserSessionStorage,
    private readonly createId: () => string = () => crypto.randomUUID()
  ) {}

  async createPlatformPixPayment(
    purchaseId: string,
    input: AddOnCheckoutSubmitInput
  ): Promise<PlatformPixPaymentData> {
    const storage = this.getStorage()
    const idempotencyKey = resolvePixIdempotencyKey(storage, purchaseId, Date.now(), this.createId)
    const response = await fetch(`${API_CLIENT_BASE}/payment-provider-payment/${purchaseId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
      body: JSON.stringify({
        termsAccepted: true,
        method: "PIX",
        customer: {
          name: input.fullName,
          email: input.email,
          taxId: input.cpfCnpj,
          cellphone: input.phone,
        },
      }),
    })
    const result = await response.json()
    if (!response.ok || !result.isValid) {
      throw new ApiRequestError(result.errorMessages?.[0] || "Erro ao gerar o PIX", response.status)
    }

    const paymentData = mapStartedPixPaymentToPaymentData(result.result as StartedPixPaymentResult)
    rememberPixExpiry(storage, purchaseId, paymentData.pix.expirationDate)
    return paymentData
  }

  async createPlatformCardPayment(purchaseId: string, input: AddOnCheckoutSubmitInput): Promise<PlatformPixPaymentData> {
    const idempotencyKey = resolvePixIdempotencyKey(this.getStorage(), purchaseId, Date.now(), this.createId, "CARD")
    const response = await fetch(`${API_CLIENT_BASE}/payment-provider-payment/${purchaseId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
      body: JSON.stringify({
        termsAccepted: true,
        method: "CARD",
        customer: { name: input.fullName, email: input.email, taxId: input.cpfCnpj, cellphone: input.phone },
        cardToken: input.cardToken,
        tokenIssuedAt: new Date().toISOString(),
        installments: input.installments,
      }),
    })
    const result = await response.json()
    if (!response.ok || !result.isValid) throw new ApiRequestError(result.errorMessages?.[0] || "Erro ao cobrar o cartão", response.status)
    return result.result as PlatformPixPaymentData
  }

  private async tryFetchPlatformCheckout(
    checkoutId: string
  ): Promise<AddOnCheckoutData | null> {
    const response = await fetch(`${API_CLIENT_BASE}/platform-checkout/${checkoutId}`);
    if (!response.ok) return null;
    const result = await response.json();
    if (!result.isValid || !result.result) return null;
    return mapPlatformPurchaseToCheckoutData(result.result as PlatformCheckoutApiResult);
  }

  async fetchCheckoutData(pendingActionId: string): Promise<AddOnCheckoutData> {
    // PlatformPurchase genérico e PendingAction legado compartilham /addon-checkout/[id].
    const platform = await this.tryFetchPlatformCheckout(pendingActionId);
    if (platform) return platform;

    const response = await fetch(`${API_CLIENT_BASE}/addon-checkout/${pendingActionId}`);

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.errorMessages?.[0] || "Erro ao carregar dados do checkout");
    }

    const result = await response.json();
    if (!result.isValid) {
      throw new Error(result.errorMessages?.[0] || "Erro ao carregar dados");
    }

    return {
      ...(result.result as AddOnCheckoutData),
      checkoutSource: "pending_action",
    };
  }

  async updateBillingType(pendingActionId: string, billingType: "PIX" | "CREDIT_CARD"): Promise<void> {
    const response = await fetch(`${API_CLIENT_BASE}/addon-checkout/${pendingActionId}/billing-type`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ billingType }),
    });
    const result = await response.json();
    if (!response.ok || !result.isValid) {
      throw new Error(result.errorMessages?.[0] || "Erro ao atualizar forma de pagamento");
    }
  }

  async updatePlatformAddonMonths(purchaseId: string, months: number): Promise<AddOnCheckoutData> {
    const response = await fetch(`${API_CLIENT_BASE}/platform-checkout/${purchaseId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ months }),
    });
    const result = await response.json();
    if (!response.ok || !result.isValid || !result.result) {
      throw new Error(result.errorMessages?.[0] || "Erro ao atualizar duração do adicional");
    }
    return mapPlatformPurchaseToCheckoutData(result.result as PlatformCheckoutApiResult);
  }

  async createPayment(pendingActionId: string, input: AddOnCheckoutSubmitInput): Promise<any> {
    const body: Record<string, unknown> = {
      // Pagar implica o aceite dos termos (aviso ao lado do botão de pagar).
      termsAccepted: true,
      billingType: input.billingType,
      fullName: input.fullName,
      email: input.email,
      phone: input.phone,
      cpfCnpj: input.cpfCnpj,
      postalCode: input.postalCode,
      address: input.address,
      addressNumber: input.addressNumber,
      neighborhood: input.neighborhood,
      complement: input.complement || undefined,
      city: input.city || undefined,
      state: input.state || undefined,
    };

    if (input.billingType === "CREDIT_CARD") {
      // Achado Codex (PR #1407, P2): o cartão vai tokenizado no navegador; dados crus nunca saem daqui.
      body.installments = input.installments;
      body.cardToken = input.cardToken;
    }

    const response = await fetch(`${API_CLIENT_BASE}/addon-checkout/${pendingActionId}/pay`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.errorMessages?.[0] || "Erro ao criar cobrança");
    }

    const result = await response.json();
    if (!result.isValid) {
      throw new Error(result.errorMessages?.[0] || "Erro ao criar cobrança");
    }

    return result.result;
  }

  async checkPaymentStatus(pendingActionId: string): Promise<PaymentStatus> {
    const response = await fetch(`${API_CLIENT_BASE}/addon-checkout/${pendingActionId}/status`);

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.errorMessages?.[0] || "Erro ao verificar status");
    }

    const result = await response.json();
    if (!result.isValid) {
      throw new Error(result.errorMessages?.[0] || "Erro ao verificar status");
    }

    return result.result;
  }
}

export const addOnCheckoutService = new AddOnCheckoutServiceImpl();
