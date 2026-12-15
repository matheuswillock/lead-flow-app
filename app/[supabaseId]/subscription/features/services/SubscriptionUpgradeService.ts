import { API_CLIENT_BASE } from "@/lib/route-map";
import { ApiRequestError } from "@/lib/http/api-request-error";
import type { CycleUpgradeOptions, CycleUpgradeCheckout } from '../types/subscription-upgrade.types';

export interface ISubscriptionUpgradeService {
  getOptions(): Promise<CycleUpgradeOptions>;
  startUpgrade(cycle: string): Promise<CycleUpgradeCheckout>;
}

type ApiOutput<T> = {
  isValid: boolean;
  errorMessages?: string[];
  result?: T | null;
};

/** Upgrade de prazo da assinatura: o servidor recalcula valor e vencimento, o navegador só envia o prazo. */
export class SubscriptionUpgradeService implements ISubscriptionUpgradeService {
  private baseUrl = `${API_CLIENT_BASE}/subscription-management/upgrade`;

  private async read<T>(response: Response, fallback: string): Promise<T> {
    const body = (await response.json().catch(() => null)) as ApiOutput<T> | null;
    if (!response.ok || !body?.isValid || !body.result) {
      throw new ApiRequestError(body?.errorMessages?.join(', ') || fallback, response.status);
    }
    return body.result;
  }

  async getOptions(): Promise<CycleUpgradeOptions> {
    const response = await fetch(this.baseUrl);
    return this.read<CycleUpgradeOptions>(response, 'Erro ao carregar as opções de upgrade.');
  }

  async startUpgrade(cycle: string): Promise<CycleUpgradeCheckout> {
    const response = await fetch(this.baseUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cycle }),
    });
    return this.read<CycleUpgradeCheckout>(response, 'Erro ao iniciar o upgrade.');
  }
}
