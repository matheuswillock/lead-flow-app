import { Prisma } from "@prisma/client"
import { prisma } from "@/app/api/infra/data/prisma"
import type {
  FeatureWaitlistEntryRecord,
  IFeatureWaitlistRepository,
  UpsertFeatureWaitlistEntryInput,
  WaitlistFeatureRecord,
  WaitlistRequesterProfileContext,
} from "./IFeatureWaitlistRepository"

const ENTRY_SELECT = {
  id: true,
  featureId: true,
  profileId: true,
  teamId: true,
  teamName: true,
  accountName: true,
  requesterRole: true,
  contactPhone: true,
  notes: true,
  createdAt: true,
  updatedAt: true,
} as const

export class FeatureWaitlistRepository implements IFeatureWaitlistRepository {
  async findFeatureBySlug(slug: string): Promise<WaitlistFeatureRecord | null> {
    return prisma.backofficeFeature.findUnique({
      where: { slug },
      select: {
        id: true,
        slug: true,
        name: true,
        description: true,
        waitlistEnabled: true,
        isActive: true,
      },
    })
  }

  async findEntryByFeatureAndProfile(
    featureId: string,
    profileId: string
  ): Promise<FeatureWaitlistEntryRecord | null> {
    return prisma.backofficeFeatureWaitlistEntry.findUnique({
      where: {
        featureId_profileId: {
          featureId,
          profileId,
        },
      },
      select: ENTRY_SELECT,
    })
  }

  async findRequesterContext(
    profileId: string,
    teamId: string
  ): Promise<WaitlistRequesterProfileContext | null> {
    const [profile, team] = await Promise.all([
      prisma.profile.findUnique({
        where: { id: profileId },
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
          phoneCountry: true,
          phoneE164: true,
        },
      }),
      prisma.team.findUnique({
        where: { id: teamId },
        select: {
          name: true,
          master: {
            select: {
              fullName: true,
              email: true,
            },
          },
        },
      }),
    ])

    if (!profile) return null

    const requesterPhone =
      profile.phoneCountry && profile.phoneCountry !== "BR" && profile.phoneE164
        ? profile.phoneE164
        : profile.phone

    return {
      profileId: profile.id,
      fullName: profile.fullName,
      email: profile.email,
      phone: requesterPhone,
      teamName: team?.name ?? null,
      accountName: team?.master?.fullName ?? team?.master?.email ?? null,
    }
  }

  async upsertEntry(
    input: UpsertFeatureWaitlistEntryInput
  ): Promise<{ entry: FeatureWaitlistEntryRecord; created: boolean }> {
    const existing = await this.findEntryByFeatureAndProfile(input.featureId, input.profileId)
    if (existing) {
      const updated = await prisma.backofficeFeatureWaitlistEntry.update({
        where: { id: existing.id },
        data: {
          teamId: input.teamId,
          teamName: input.teamName,
          accountName: input.accountName,
          requesterRole: input.requesterRole,
          contactPhone: input.contactPhone,
          notes: input.notes,
        },
        select: ENTRY_SELECT,
      })
      return { entry: updated, created: false }
    }

    try {
      const created = await prisma.backofficeFeatureWaitlistEntry.create({
        data: {
          featureId: input.featureId,
          profileId: input.profileId,
          teamId: input.teamId,
          teamName: input.teamName,
          accountName: input.accountName,
          requesterRole: input.requesterRole,
          contactPhone: input.contactPhone,
          notes: input.notes,
        },
        select: ENTRY_SELECT,
      })
      return { entry: created, created: true }
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        const updated = await prisma.backofficeFeatureWaitlistEntry.update({
          where: {
            featureId_profileId: {
              featureId: input.featureId,
              profileId: input.profileId,
            },
          },
          data: {
            teamId: input.teamId,
            teamName: input.teamName,
            accountName: input.accountName,
            requesterRole: input.requesterRole,
            contactPhone: input.contactPhone,
            notes: input.notes,
          },
          select: ENTRY_SELECT,
        })
        return { entry: updated, created: false }
      }
      throw error
    }
  }
}

export const featureWaitlistRepository = new FeatureWaitlistRepository()
