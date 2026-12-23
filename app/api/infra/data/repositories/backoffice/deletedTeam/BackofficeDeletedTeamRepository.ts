import type { UserRole } from "@prisma/client"
import { prisma } from "@/app/api/infra/data/prisma"
import type { DeletedTeamForRestore, IBackofficeDeletedTeamRepository } from "./IBackofficeDeletedTeamRepository"

export class BackofficeDeletedTeamRepository implements IBackofficeDeletedTeamRepository {
  async findDeletedTeam(teamId: string): Promise<DeletedTeamForRestore | null> {
    const team = await prisma.team.findFirst({
      where: { id: teamId, deletedAt: { not: null } },
      select: { id: true, name: true, masterId: true, isDefault: true, master: { select: { deletedAt: true } } },
    })
    if (!team) return null
    return {
      id: team.id,
      name: team.name,
      masterId: team.masterId,
      isDefault: team.isDefault,
      masterDeleted: team.master.deletedAt !== null,
    }
  }

  async restoreTeam(input: { teamId: string; masterId: string; actorProfileId: string }): Promise<boolean> {
    return prisma.$transaction(async (tx) => {
      const restored = await tx.team.updateMany({
        where: { id: input.teamId, deletedAt: { not: null } },
        data: { deletedAt: null, deletedByProfileId: null },
      })
      if (restored.count === 0) return false

      // O master volta como gerente, do mesmo jeito que createTeamForMaster o põe ao criar o time.
      await tx.teamMember.upsert({
        where: { teamId_profileId: { teamId: input.teamId, profileId: input.masterId } },
        update: {},
        create: { teamId: input.teamId, profileId: input.masterId, role: "manager" as UserRole, functions: [] },
      })

      // Nunca dois times padrão: se outro time ativo já é o padrão, o restaurado deixa de ser.
      const team = await tx.team.findUnique({ where: { id: input.teamId }, select: { isDefault: true } })
      if (team?.isDefault) {
        const otherDefault = await tx.team.findFirst({
          where: { masterId: input.masterId, isDefault: true, deletedAt: null, NOT: { id: input.teamId } },
          select: { id: true },
        })
        if (otherDefault) {
          await tx.team.update({ where: { id: input.teamId }, data: { isDefault: false } })
        }
      }

      await tx.backofficeDeletionAuditLog.create({
        data: {
          entityType: "TEAM",
          entityId: input.teamId,
          action: "restore_team",
          actorProfileId: input.actorProfileId,
          payload: { masterId: input.masterId },
        },
      })
      return true
    })
  }
}
