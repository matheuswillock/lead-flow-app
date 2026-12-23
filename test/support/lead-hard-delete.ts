import type { PrismaClient } from "@prisma/client";

/**
 * Remoção física de leads só para limpar fixture de teste (banco descartável).
 *
 * O trigger de bloqueio aceita a exceção `app.allow_lead_hard_delete` apenas quando ligada na própria
 * transação: o `set_config(..., true)` é local e some ao fim dela. Produção não passa por aqui: lead
 * sai do banco somente pela purga da lixeira.
 */
type HardDeleteClient = Pick<PrismaClient, "$transaction">;

export async function hardDeleteLeadsByIds(prisma: HardDeleteClient, leadIds: string[]): Promise<void> {
  if (leadIds.length === 0) return;
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.allow_lead_hard_delete', 'on', true)`;
    await tx.$executeRaw`DELETE FROM corretor_studio_leads WHERE id = ANY(${leadIds}::uuid[])`;
  });
}

export async function hardDeleteLeadsByTeam(prisma: HardDeleteClient, teamId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.allow_lead_hard_delete', 'on', true)`;
    await tx.$executeRaw`DELETE FROM corretor_studio_leads WHERE "teamId" = ${teamId}::uuid`;
  });
}

export async function hardDeleteBackofficeLeadsByIds(prisma: HardDeleteClient, leadIds: string[]): Promise<void> {
  if (leadIds.length === 0) return;
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT set_config('app.allow_lead_hard_delete', 'on', true)`;
    await tx.$executeRaw`DELETE FROM backoffice_leads WHERE id = ANY(${leadIds}::uuid[])`;
  });
}
