import type { Output } from "@/lib/output";

export interface IScheduleShareUseCase {
  createPublicShare(input: { leadId: string; teamId: string; actorProfileId: string }): Promise<Output>;
  getPublicShare(token: string): Promise<Output>;
}
