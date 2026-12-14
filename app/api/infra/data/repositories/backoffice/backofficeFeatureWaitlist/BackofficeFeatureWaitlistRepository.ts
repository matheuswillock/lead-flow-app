import { prisma } from "@/app/api/infra/data/prisma"
import type {
  BackofficeWaitlistEntryItem,
  BackofficeWaitlistFeatureItem,
  IBackofficeFeatureWaitlistRepository,
} from "./IBackofficeFeatureWaitlistRepository"

export class BackofficeFeatureWaitlistRepository implements IBackofficeFeatureWaitlistRepository {
  async listFeaturesWithWaitlistCounts(): Promise<BackofficeWaitlistFeatureItem[]> {
    const rows = await prisma.backofficeFeature.findMany({
      where: {
        OR: [{ waitlistEnabled: true }, { waitlistEntries: { some: {} } }],
      },
      select: {
        id: true,
        slug: true,
        name: true,
        description: true,
        waitlistEnabled: true,
        isActive: true,
        _count: {
          select: {
            waitlistEntries: true,
          },
        },
      },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    })

    return rows.map((row) => ({
      id: row.id,
      slug: row.slug,
      name: row.name,
      description: row.description,
      waitlistEnabled: row.waitlistEnabled,
      isActive: row.isActive,
      entryCount: row._count.waitlistEntries,
    }))
  }

  async listEntries(params?: { featureId?: string | null }): Promise<BackofficeWaitlistEntryItem[]> {
    const rows = await prisma.backofficeFeatureWaitlistEntry.findMany({
      where: params?.featureId ? { featureId: params.featureId } : undefined,
      select: {
        id: true,
        featureId: true,
        profileId: true,
        teamName: true,
        accountName: true,
        requesterRole: true,
        contactPhone: true,
        notes: true,
        createdAt: true,
        feature: {
          select: {
            slug: true,
            name: true,
          },
        },
        profile: {
          select: {
            fullName: true,
            email: true,
            phone: true,
          },
        },
      },
      orderBy: [{ createdAt: "desc" }],
    })

    return rows.map((row) => ({
      id: row.id,
      featureId: row.featureId,
      featureSlug: row.feature.slug,
      featureName: row.feature.name,
      profileId: row.profileId,
      userName: row.profile.fullName ?? row.profile.email,
      userEmail: row.profile.email,
      contactPhone: row.contactPhone ?? row.profile.phone ?? null,
      accountName: row.accountName,
      teamName: row.teamName,
      requesterRole: row.requesterRole,
      notes: row.notes,
      createdAt: row.createdAt,
    }))
  }

  async findEntryById(id: string): Promise<{ id: string } | null> {
    return prisma.backofficeFeatureWaitlistEntry.findUnique({
      where: { id },
      select: { id: true },
    })
  }

  async deleteEntry(id: string): Promise<void> {
    await prisma.backofficeFeatureWaitlistEntry.delete({
      where: { id },
    })
  }
}

export const backofficeFeatureWaitlistRepository = new BackofficeFeatureWaitlistRepository()
