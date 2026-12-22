import type {
  IPublicScheduleShareService,
  PublicScheduleShareData,
} from "./IPublicScheduleShareService";
import { API_CLIENT_BASE } from "@/lib/route-map";

export class PublicScheduleShareService implements IPublicScheduleShareService {
  async getSchedule(token: string): Promise<PublicScheduleShareData> {
    const response = await fetch(`${API_CLIENT_BASE}/public-schedules/${token}`, {
      cache: "no-store",
    });
    const result = await response.json();

    if (!response.ok || !result?.isValid || !result?.result) {
      const message =
        Array.isArray(result?.errorMessages) && result.errorMessages.length > 0
          ? result.errorMessages.join(", ")
          : "Não foi possível carregar o agendamento.";
      throw new Error(message);
    }

    return result.result as PublicScheduleShareData;
  }

  async recordInteraction(
    token: string,
    eventType: "open" | "click",
    idempotencyKey: string,
  ): Promise<void> {
    const response = await fetch(`${API_CLIENT_BASE}/public-schedules/${token}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": idempotencyKey,
      },
      body: JSON.stringify({ eventType }),
      keepalive: true,
    });
    if (!response.ok) throw new Error("Falha ao registrar interação da reunião.");
  }

  async respondToRsvp(
    token: string,
    response: "yes" | "maybe" | "no",
    idempotencyKey: string,
  ): Promise<void> {
    const result = await fetch(`${API_CLIENT_BASE}/public-schedules/${token}/rsvp`, {
      method: "POST",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": idempotencyKey,
      },
      body: JSON.stringify({ response }),
    }).then((response) => response.json());

    if (!result?.isValid) {
      const message = Array.isArray(result?.errorMessages) ? result.errorMessages[0] : null;
      throw new Error(message || "Não foi possível registrar sua resposta.");
    }
  }
}

export const publicScheduleShareService = new PublicScheduleShareService();
