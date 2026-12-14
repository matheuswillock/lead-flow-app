import { prisma } from "@/app/api/infra/data/prisma"

export interface BackofficeMasterRenewalTarget {
  id: string
  email: string
  fullName: string | null
  supabaseId: string | null
  isMaster: boolean
  hasPermanentSubscription: boolean
}

export interface IBackofficeRenewalLinkRepository {
  findMasterById(masterId: string): Promise<BackofficeMasterRenewalTarget | null>
}

export class BackofficeRenewalLinkRepository implements IBackofficeRenewalLinkRepository {
  findMasterById(masterId: string): Promise<BackofficeMasterRenewalTarget | null> {
    return prisma.profile.findUnique({
      where: { id: masterId },
      select: {
        id: true,
        email: true,
        fullName: true,
        supabaseId: true,
        isMaster: true,
        hasPermanentSubscription: true,
      },
    })
  }
}

export const backofficeRenewalLinkRepository = new BackofficeRenewalLinkRepository()
