import { afterAll, describe, expect, it } from "bun:test";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { prisma } from "@/app/api/infra/data/prisma";

/**
 * Roda o SQL da migration num Postgres real com um master elegível.
 *
 * A CI aplica as migrations num banco sem contas. O INSERT das permissões não encontrava linhas e passava,
 * mas falhou em produção: `backoffice_feature_grants.id` não tem default no banco.
 *
 * Tudo acontece numa transação desfeita no fim: a migration alcança todos os masters elegíveis do banco.
 */
const MIGRATION = "20261218060318_backfill-anti-no-show-beta-grants.sql";
const sql = readFileSync(join(import.meta.dir, MIGRATION), "utf-8");

if (process.env.MIGRATIONS_INTEGRATION_TEST !== "1") {
  throw new Error("defina MIGRATIONS_INTEGRATION_TEST=1. Rode: bun run test:integration:migrations:local");
}
if (!/@(127\.0\.0\.1|localhost|host\.docker\.internal)[:/]/.test(process.env.DATABASE_URL ?? "")) {
  throw new Error("abortado: DATABASE_URL não é local. Este teste escreve no banco.");
}

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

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

async function createMaster(tx: Tx, subscriptionStatus: "active" | "canceled"): Promise<string> {
  const profile = await tx.profile.create({
    data: {
      email: `anti-no-show-${randomUUID()}@example.test`,
      fullName: "Master E2E",
      supabaseId: randomUUID(),
      role: "manager",
      isMaster: true,
    },
    select: { id: true },
  });
  const product = await tx.backofficeProduct.create({
    data: { name: `CRM ${randomUUID()}`, type: "PLAN", featureSlugs: ["crm"] },
    select: { id: true },
  });
  await tx.profileSubscription.create({
    data: { profileId: profile.id, productId: product.id, subscriptionStatus },
  });
  return profile.id;
}

const grantsOf = (tx: Tx, profileId: string) =>
  tx.backofficeFeatureGrant.findMany({
    where: { profileId, feature: { slug: "anti-no-show" } },
    select: { id: true, grantType: true, accessLevel: true, betaTeamScope: true, isActive: true },
  });

afterAll(() => prisma.$disconnect());

describe("migration do beta do Anti no-show", () => {
  it("libera o beta para o master com CRM ativo, só para ele, e pode rodar de novo", async () => {
    await inDiscardedTransaction(async (tx) => {
      await tx.backofficeFeature.upsert({
        where: { slug: "crm" },
        create: { slug: "crm", name: "CRM" },
        update: {},
      });
      const eligible = await createMaster(tx, "active");
      const canceled = await createMaster(tx, "canceled");

      await tx.$executeRawUnsafe(sql);

      const first = await grantsOf(tx, eligible);
      expect(first).toEqual([
        {
          id: expect.any(String),
          grantType: "BETA",
          accessLevel: "FULL",
          betaTeamScope: "ALL_TEAMS",
          isActive: true,
        },
      ]);
      expect(await grantsOf(tx, canceled)).toEqual([]);

      await tx.$executeRawUnsafe(sql);
      expect(await grantsOf(tx, eligible)).toEqual(first);
    });
  });
});
