import { prisma } from "@/app/api/infra/data/prisma"

/**
 * Lê a tabela de guarda do time. Só devolve a pausa enquanto ela ainda vale: passado o horário,
 * a tela deixa de mostrar o aviso sem precisar de outra consulta.
 */
export async function readDeletionPausedUntil(input: { teamId: string; now: Date }): Promise<Date | null> {
  const rows = await prisma.$queryRaw<{ pausedUntil: Date }[]>`
    SELECT "pausedUntil"
      FROM corretor_studio_lead_deletion_guards
     WHERE "teamId" = ${input.teamId}::uuid
       AND "pausedUntil" > ${input.now}`
  return rows[0]?.pausedUntil ?? null
}
