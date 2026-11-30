import { describe, expect, it, mock } from "bun:test";

type Args = Record<string, unknown>;
const verifiedAt = new Date("2026-11-23T00:00:00.000Z");
const pendingRow = {
  id: "outbox-pending",
  profileId: "profile-1",
  eventType: "agenda.daily_0700" as const,
  phone: "11987654321",
  message: "Agenda de hoje",
};
const findMany = mock(async (args: Args) => {
  const where = args.where as { status?: string };
  return where.status === "pending" ? [pendingRow] : [];
});
const updateMany = mock(async (_args: Args) => ({ count: 1 }));
const profileFindUnique = mock(async () => ({ phone: "(11) 98765-4321", whatsappPhoneVerifiedAt: verifiedAt }));
const tx = {
  bethaniaOutbox: { findMany, updateMany },
  bethaniaDeliveryLog: { create: mock(async (_args: Args) => ({})) },
  profile: { findUnique: profileFindUnique },
  bethaniaGlobalControl: { findUnique: mock(async () => null) },
  bethaniaEventControl: { findUnique: mock(async () => null) },
};
const transaction = mock(async (callback: (value: typeof tx) => unknown) => callback(tx));
mock.module("@/app/api/infra/data/prisma", () => ({ prisma: { $transaction: transaction } }));

const { PrismaBethaniaOutboxRepository } = await import("./BethaniaOutboxRepository");

describe("PrismaBethaniaOutboxRepository.claimDue phone normalization", () => {
  it("dispatches a legacy pending row to the current profile phone in E.164", async () => {
    const result = await new PrismaBethaniaOutboxRepository().claimDue(5);

    expect(result.suppressed).toBe(0);
    expect(result.items).toEqual([{
      id: pendingRow.id,
      eventType: pendingRow.eventType,
      phone: "+5511987654321",
      message: pendingRow.message,
    }]);
  });
});
