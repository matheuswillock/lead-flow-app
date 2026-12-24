import type { Output } from "@/lib/output";

export interface IScheduleShareUseCase {
  getExistingPublicShare(input: { leadId: string; teamId: string }): Promise<Output>;
  createPublicShare(input: { leadId: string; teamId: string; actorProfileId: string }): Promise<Output>;
  getPublicShare(token: string): Promise<Output>;
  recordPublicInteraction(input: {
    token: string;
    eventType: "open" | "click";
    idempotencyKey: string;
  }): Promise<Output>;
  recordPublicRsvp(input: {
    token: string;
    response: "yes" | "maybe" | "no";
    idempotencyKey: string;
  }): Promise<Output>;
  processPendingRsvpEvents(): Promise<Output>;
}
