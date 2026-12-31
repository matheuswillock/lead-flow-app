import { Prisma } from "@prisma/client"

export type AlertTx = Prisma.TransactionClient

/**
 * Trava a rajada antes de decidir se ela terminou. Sem a trava, duas entregas concluindo ao mesmo
 * tempo poderiam ler "ainda há uma aberta" uma da outra e deixar o snapshot para trás.
 */
export async function lockBurst(tx: AlertTx, burstId: string): Promise<void> {
  await tx.$queryRaw`
    SELECT id FROM corretor_studio_lead_deletion_bursts WHERE id = ${burstId}::uuid FOR UPDATE`
}

/**
 * Zera o snapshot da rajada (dados pessoais) só quando nenhuma entrega dela segue em pending/sending.
 * Chamar com a rajada já travada por `lockBurst`, na mesma transação da mudança de estado.
 */
export async function clearSnapshotWhenSettled(tx: AlertTx, burstId: string): Promise<void> {
  const open = await tx.leadDeletionAlertDelivery.count({
    where: { burstId, status: { in: ["pending", "sending"] } },
  })
  if (open > 0) return

  await tx.leadDeletionBurst.update({
    where: { id: burstId },
    data: { snapshot: Prisma.DbNull },
  })
}
