import { prisma } from "@/app/api/infra/data/prisma"
import type {
  IBackofficeMonthlyPixOfferRepository,
  MonthlyPixOfferMasterRecord,
} from "./IBackofficeMonthlyPixOfferRepository"

type ProfileMasterRow = {
  id: string
  fullName: string | null
  email: string
  hasMonthlyPixOffer: boolean
  teamsOwned: Array<{ id: string; name: string }>
}

function toMasterRecord(row: ProfileMasterRow): MonthlyPixOfferMasterRecord {
  return {
    profileId: row.id,
    fullName: row.fullName?.trim() || row.email,
    email: row.email,
    hasMonthlyPixOffer: row.hasMonthlyPixOffer,
    teams: row.teamsOwned.map((team) => ({ id: team.id, name: team.name })),
  }
}

export class BackofficeMonthlyPixOfferRepository implements IBackofficeMonthlyPixOfferRepository {
  async listMasters(): Promise<MonthlyPixOfferMasterRecord[]> {
    const rows = await prisma.profile.findMany({
      where: { isMaster: true, deletedAt: null },
      select: {
        id: true,
        fullName: true,
        email: true,
        hasMonthlyPixOffer: true,
        teamsOwned: {
          where: { deletedAt: null },
          select: { id: true, name: true },
          orderBy: { createdAt: "asc" },
        },
      },
      orderBy: [{ hasMonthlyPixOffer: "desc" }, { fullName: "asc" }, { email: "asc" }],
    })

    return rows.map(toMasterRecord)
  }

  async setMonthlyPixOffer(profileId: string, enabled: boolean): Promise<MonthlyPixOfferMasterRecord | null> {
    const existing = await prisma.profile.findFirst({
      where: { id: profileId, isMaster: true, deletedAt: null },
      select: { id: true },
    })
    if (!existing) return null

    const updated = await prisma.profile.update({
      where: { id: profileId },
      data: { hasMonthlyPixOffer: enabled },
      select: {
        id: true,
        fullName: true,
        email: true,
        hasMonthlyPixOffer: true,
        teamsOwned: {
          where: { deletedAt: null },
          select: { id: true, name: true },
          orderBy: { createdAt: "asc" },
        },
      },
    })

    return toMasterRecord(updated)
  }
}

export const backofficeMonthlyPixOfferRepository = new BackofficeMonthlyPixOfferRepository()
