import { afterAll, describe, expect, it } from "bun:test";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { prisma } from "@/app/api/infra/data/prisma";

/**
 * Roda o SQL da migration num Postgres real com as duas contas no estado em que estão em produção.
 * A CI aplica a migration num banco sem elas, onde nada acontece. Tudo é desfeito no fim.
 */
const MIGRATION = "20261228170714_recupera-ciclo-pago-avantar-you-pop.sql";
const sql = readFileSync(join(import.meta.dir, MIGRATION), "utf-8");

if (process.env.MIGRATIONS_INTEGRATION_TEST !== "1") {
  throw new Error("defina MIGRATIONS_INTEGRATION_TEST=1. Rode: bun run test:integration:migrations:local");
}
if (!/@(127\.0\.0\.1|localhost|host\.docker\.internal)[:/]/.test(process.env.DATABASE_URL ?? "")) {
  throw new Error("abortado: DATABASE_URL não é local. Este teste escreve no banco.");
}

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

const AVANTAR = {
  profileId: "3b1c6493-698e-4816-a244-f092df5e9331",
  paymentId: "832530a2-82da-4d57-962a-f963c9f2594f",
  cycle: "monthly",
  storedDueDate: "2026-10-04T00:00:00.000Z",
  paidDueDate: "2027-01-13T00:00:00.000Z",
};
const YOU_POP = {
  profileId: "2fc0b720-8bf3-468d-b040-fa2651b0a65f",
  paymentId: "ac035804-0ec4-4159-950d-1206d177bd2a",
  cycle: "annual",
  storedDueDate: "2027-12-04T03:00:00.000Z",
  paidDueDate: "2027-12-04T03:00:00.000Z",
};
type Account = typeof AVANTAR;

class Rollback extends Error {}

async function inDiscardedTransaction(run: (tx: Tx) => Promise<void>): Promise<void> {
  try {
    await prisma.$transaction(
      async (tx) => {
        await run(tx);
        throw new Rollback();
      },
      { timeout: 30_000 },
    );
  } catch (error) {
    if (!(error instanceof Rollback)) throw error;
  }
}

async function createOverwrittenAccount(tx: Tx, account: Account, paymentStatus = "completed") {
  const subscriptionState = {
    subscriptionStatus: "past_due" as const,
    subscriptionNextDueDate: new Date(account.storedDueDate),
    subscriptionCycle: account.cycle,
  };
  await tx.profile.create({
    data: {
      id: account.profileId,
      email: `paid-cycle-${randomUUID()}@example.test`,
      supabaseId: randomUUID(),
      role: "manager",
      isMaster: true,
      ...subscriptionState,
    },
  });
  await tx.profileSubscription.create({ data: { profileId: account.profileId, ...subscriptionState } });
  await tx.billingGracePayment.create({
    data: {
      id: account.paymentId,
      accountId: account.profileId,
      cycle: account.cycle,
      amountCents: 14970,
      effectivePriceCents: 14970,
      status: paymentStatus,
      provider: "OUTRO_PSP",
      providerEnvironment: "PRODUCTION",
      idempotencyKey: randomUUID(),
      completedAt: new Date("2026-12-16T14:50:04.000Z"),
    },
  });
}

async function stateOf(tx: Tx, profileId: string) {
  const select = { subscriptionStatus: true, subscriptionNextDueDate: true, subscriptionCycle: true } as const;
  const [profile, subscription, logs] = await Promise.all([
    tx.profile.findUnique({ where: { id: profileId }, select }),
    tx.profileSubscription.findUnique({ where: { profileId }, select: { ...select, provider: true } }),
    tx.subscriptionChangeLog.findMany({ where: { profileId } }),
  ]);
  return { profile, subscription, logs };
}

afterAll(() => prisma.$disconnect());

describe("migration que devolve o ciclo pago da Avantar e da You Pop", () => {
  it("reativa as duas com o vencimento do ciclo pago, registra o que resolveu e pode rodar de novo", async () => {
    await inDiscardedTransaction(async (tx) => {
      await createOverwrittenAccount(tx, AVANTAR);
      await createOverwrittenAccount(tx, YOU_POP);

      await tx.$executeRawUnsafe(sql);
      await tx.$executeRawUnsafe(sql);

      for (const account of [AVANTAR, YOU_POP]) {
        const { profile, subscription, logs } = await stateOf(tx, account.profileId);
        const paidPeriod = {
          subscriptionStatus: "active",
          subscriptionNextDueDate: new Date(account.paidDueDate),
          subscriptionCycle: account.cycle,
        };
        expect(profile).toEqual(paidPeriod as never);
        expect(subscription).toEqual({ ...paidPeriod, provider: "OUTRO_PSP" } as never);
        expect(logs).toHaveLength(1);
        expect(logs[0]).toMatchObject({
          changeType: "paid_cycle_restored",
          eventType: "restored",
          before: { profileStatus: "past_due", profileSubscriptionStatus: "past_due", provider: null },
          after: { profileStatus: "active", profileSubscriptionStatus: "active", provider: "OUTRO_PSP" },
          metadata: { paymentId: account.paymentId, resolution: expect.stringContaining("Vencimento") },
        });
      }
    });
  });

  it("não reativa conta sem o pagamento concluído", async () => {
    await inDiscardedTransaction(async (tx) => {
      await createOverwrittenAccount(tx, AVANTAR, "pending");

      await tx.$executeRawUnsafe(sql);

      const { subscription, logs } = await stateOf(tx, AVANTAR.profileId);
      expect(subscription?.subscriptionStatus).toBe("past_due");
      expect(logs).toEqual([]);
    });
  });

  it("não mexe em conta que já mudou de vencimento depois do diagnóstico", async () => {
    await inDiscardedTransaction(async (tx) => {
      await createOverwrittenAccount(tx, AVANTAR);
      const renewedDueDate = new Date("2027-02-13T00:00:00.000Z");
      await tx.profileSubscription.update({
        where: { profileId: AVANTAR.profileId },
        data: { subscriptionNextDueDate: renewedDueDate },
      });

      await tx.$executeRawUnsafe(sql);

      const { subscription, logs } = await stateOf(tx, AVANTAR.profileId);
      expect(subscription).toMatchObject({ subscriptionStatus: "past_due", subscriptionNextDueDate: renewedDueDate });
      expect(logs).toEqual([]);
    });
  });
});
