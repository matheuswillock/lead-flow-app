import type { Prisma } from "@prisma/client"
import { prisma } from "@/app/api/infra/data/prisma"
import type {
  BackofficeEmailDispatchPreviewRecord,
  BackofficeEmailLogProfileRef,
  BackofficeUnifiedEmailEventItem,
  BackofficeUnifiedEmailLogFilters,
  BackofficeUnifiedEmailLogItem,
  BackofficeUnifiedEmailLogListResult,
  BackofficeUnifiedEmailSource,
  IBackofficeEmailDispatchLogsRepository,
} from "./IBackofficeEmailDispatchLogsRepository"

function toMetadataRecord(value: Prisma.JsonValue | null): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

function normalizeEmail(value: string): string {
  return value.trim().toLowerCase()
}

function buildEmailProfileLookup(profiles: BackofficeEmailLogProfileRef[]) {
  const byId = new Map<string, BackofficeEmailLogProfileRef>()
  const byEmail = new Map<string, { profile: BackofficeEmailLogProfileRef; kind: "account" | "google" }>()

  for (const profile of profiles) {
    byId.set(profile.id, profile)
    const accountEmail = normalizeEmail(profile.email)
    if (accountEmail) {
      byEmail.set(accountEmail, { profile, kind: "account" })
    }
    const googleEmail = profile.googleEmail ? normalizeEmail(profile.googleEmail) : ""
    if (googleEmail && !byEmail.has(googleEmail)) {
      byEmail.set(googleEmail, { profile, kind: "google" })
    }
  }

  return { byId, byEmail }
}

function buildDispatchWhere(
  profileIds: string[],
  filters: BackofficeUnifiedEmailLogFilters
): Prisma.BackofficeEmailDispatchWhereInput {
  const andClauses: Prisma.BackofficeEmailDispatchWhereInput[] = [
    { profileId: { in: profileIds } },
  ]

  const query = filters.query?.trim()
  if (query) {
    andClauses.push({
      OR: [
        { subject: { contains: query, mode: "insensitive" } },
        { recipientEmail: { contains: query, mode: "insensitive" } },
      ],
    })
  }

  if (filters.statuses?.length) {
    andClauses.push({
      status: { in: filters.statuses as Prisma.EnumBackofficeEmailDispatchStatusFilter["in"] },
    })
  }

  if (filters.providers?.length) {
    andClauses.push({
      provider: { in: filters.providers as Prisma.EnumBackofficeEmailDispatchProviderFilter["in"] },
    })
  }

  const dispatchCategories = filters.categories?.filter((c) => c !== "campaign") ?? []
  if (filters.categories?.length) {
    if (dispatchCategories.length === 0) {
      // Only "campaign" category was selected -> exclude transactional dispatches
      return { id: { in: [] } }
    }
    andClauses.push({
      category: {
        in: dispatchCategories as Prisma.EnumBackofficeEmailDispatchCategoryFilter["in"],
      },
    })
  }

  if (filters.dateFrom || filters.dateTo) {
    andClauses.push({
      createdAt: {
        ...(filters.dateFrom ? { gte: filters.dateFrom } : {}),
        ...(filters.dateTo ? { lte: filters.dateTo } : {}),
      },
    })
  }

  return { AND: andClauses }
}

function shouldQueryCampaignLogs(filters: BackofficeUnifiedEmailLogFilters): boolean {
  if (filters.providers?.length && !filters.providers.includes("resend")) {
    return false
  }
  if (filters.categories?.length && !filters.categories.includes("campaign")) {
    return false
  }
  return true
}

function buildCampaignLogWhere(
  recipientEmails: string[],
  filters: BackofficeUnifiedEmailLogFilters
): Prisma.BackofficeEmailLogWhereInput {
  const andClauses: Prisma.BackofficeEmailLogWhereInput[] = [
    { recipientEmail: { in: recipientEmails, mode: "insensitive" } },
  ]

  const query = filters.query?.trim()
  if (query) {
    andClauses.push({
      OR: [
        { recipientEmail: { contains: query, mode: "insensitive" } },
        { campaign: { name: { contains: query, mode: "insensitive" } } },
        { dispatch: { templateSubjectSnapshot: { contains: query, mode: "insensitive" } } },
      ],
    })
  }

  if (filters.statuses?.length) {
    const validCampaignStatuses = filters.statuses.filter(
      (s) => s !== "delivery_delayed" && s !== "suppressed"
    )
    if (validCampaignStatuses.length === 0) {
      return { id: { in: [] } }
    }
    andClauses.push({
      status: { in: validCampaignStatuses as Prisma.EnumBackofficeEmailLogStatusFilter["in"] },
    })
  }

  if (filters.dateFrom || filters.dateTo) {
    andClauses.push({
      createdAt: {
        ...(filters.dateFrom ? { gte: filters.dateFrom } : {}),
        ...(filters.dateTo ? { lte: filters.dateTo } : {}),
      },
    })
  }

  return { AND: andClauses }
}

export class BackofficeEmailDispatchLogsRepository
  implements IBackofficeEmailDispatchLogsRepository
{
  async findProfileById(profileId: string): Promise<BackofficeEmailLogProfileRef | null> {
    const profile = await prisma.profile.findUnique({
      where: { id: profileId },
      select: {
        id: true,
        fullName: true,
        email: true,
        googleConnection: { select: { googleEmail: true } },
      },
    })

    if (!profile) return null

    return {
      id: profile.id,
      fullName: profile.fullName,
      email: profile.email,
      googleEmail: profile.googleConnection?.googleEmail ?? null,
    }
  }

  async findClientAccountProfiles(masterId: string): Promise<BackofficeEmailLogProfileRef[]> {
    const master = await this.findProfileById(masterId)
    if (!master) return []

    const teamMembers = await prisma.teamMember.findMany({
      where: {
        team: { masterId },
      },
      select: {
        profile: {
          select: {
            id: true,
            fullName: true,
            email: true,
            googleConnection: { select: { googleEmail: true } },
          },
        },
      },
    })

    const map = new Map<string, BackofficeEmailLogProfileRef>()
    map.set(master.id, master)

    for (const member of teamMembers) {
      if (!member.profile) continue
      map.set(member.profile.id, {
        id: member.profile.id,
        fullName: member.profile.fullName,
        email: member.profile.email,
        googleEmail: member.profile.googleConnection?.googleEmail ?? null,
      })
    }

    return Array.from(map.values())
  }

  async listUnifiedLogs(input: {
    profiles: BackofficeEmailLogProfileRef[]
    filters: BackofficeUnifiedEmailLogFilters
    page: number
    pageSize: number
  }): Promise<BackofficeUnifiedEmailLogListResult> {
    const { profiles, filters, page, pageSize } = input
    if (profiles.length === 0) {
      return { items: [], totalItems: 0 }
    }

    const filteredProfiles = filters.memberProfileId
      ? profiles.filter((p) => p.id === filters.memberProfileId)
      : profiles

    if (filteredProfiles.length === 0) {
      return { items: [], totalItems: 0 }
    }

    const { byId, byEmail } = buildEmailProfileLookup(filteredProfiles)
    const profileIds = Array.from(byId.keys())
    const recipientEmails = Array.from(byEmail.keys())

    const dispatchWhere = buildDispatchWhere(profileIds, filters)
    const includeCampaigns = shouldQueryCampaignLogs(filters) && recipientEmails.length > 0
    const campaignWhere = includeCampaigns
      ? buildCampaignLogWhere(recipientEmails, filters)
      : null

    const [dispatchRows, campaignRows] = await Promise.all([
      prisma.backofficeEmailDispatch.findMany({
        where: dispatchWhere,
        select: {
          id: true,
          profileId: true,
          recipientEmail: true,
          recipientKind: true,
          provider: true,
          category: true,
          subject: true,
          status: true,
          errorMessage: true,
          templateName: true,
          htmlContent: true,
          textContent: true,
          resendEmailId: true,
          sentAt: true,
          deliveredAt: true,
          openedAt: true,
          clickedAt: true,
          bouncedAt: true,
          complainedAt: true,
          createdAt: true,
          events: {
            select: {
              id: true,
              type: true,
              occurredAt: true,
              metadata: true,
            },
            orderBy: { occurredAt: "desc" },
            take: 20,
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      campaignWhere
        ? prisma.backofficeEmailLog.findMany({
            where: campaignWhere,
            select: {
              id: true,
              recipientEmail: true,
              status: true,
              errorMessage: true,
              resendEmailId: true,
              sentAt: true,
              deliveredAt: true,
              openedAt: true,
              clickedAt: true,
              bouncedAt: true,
              complainedAt: true,
              createdAt: true,
              campaign: {
                select: {
                  name: true,
                  resendTemplateName: true,
                },
              },
              dispatch: {
                select: {
                  templateSubjectSnapshot: true,
                },
              },
              events: {
                select: {
                  id: true,
                  type: true,
                  occurredAt: true,
                  metadata: true,
                },
                orderBy: { occurredAt: "desc" },
                take: 20,
              },
            },
            orderBy: { createdAt: "desc" },
          })
        : Promise.resolve([]),
    ])

    const dispatchItems: BackofficeUnifiedEmailLogItem[] = dispatchRows.map((row) => {
      const profile = byId.get(row.profileId)
      return {
        id: row.id,
        source: "dispatch",
        profileId: row.profileId,
        profileName: profile?.fullName ?? null,
        recipientEmail: row.recipientEmail,
        recipientKind: row.recipientKind,
        provider: row.provider,
        category: row.category,
        subject: row.subject,
        status: row.status,
        errorMessage: row.errorMessage,
        campaignName: null,
        templateName: row.templateName,
        hasPreview: Boolean(row.htmlContent || row.textContent || row.resendEmailId),
        resendEmailId: row.resendEmailId,
        sentAt: row.sentAt,
        deliveredAt: row.deliveredAt,
        openedAt: row.openedAt,
        clickedAt: row.clickedAt,
        bouncedAt: row.bouncedAt,
        complainedAt: row.complainedAt,
        createdAt: row.createdAt,
        events: row.events.map((event) => ({
          id: event.id,
          type: event.type,
          occurredAt: event.occurredAt,
          metadata: toMetadataRecord(event.metadata),
        })),
      }
    })

    const campaignItems: BackofficeUnifiedEmailLogItem[] = campaignRows.map((row) => {
      const match = byEmail.get(normalizeEmail(row.recipientEmail))
      return {
        id: row.id,
        source: "campaign_log",
        profileId: match?.profile.id ?? null,
        profileName: match?.profile.fullName ?? null,
        recipientEmail: row.recipientEmail,
        recipientKind: match?.kind ?? "account",
        provider: "resend",
        category: "campaign",
        subject: row.dispatch.templateSubjectSnapshot || row.campaign.name,
        status: row.status,
        errorMessage: row.errorMessage,
        campaignName: row.campaign.name,
        templateName: row.campaign.resendTemplateName,
        hasPreview: true,
        resendEmailId: row.resendEmailId,
        sentAt: row.sentAt,
        deliveredAt: row.deliveredAt,
        openedAt: row.openedAt,
        clickedAt: row.clickedAt,
        bouncedAt: row.bouncedAt,
        complainedAt: row.complainedAt,
        createdAt: row.createdAt,
        events: row.events.map((event) => ({
          id: event.id,
          type: event.type,
          occurredAt: event.occurredAt,
          metadata: toMetadataRecord(event.metadata),
        })),
      }
    })

    const merged = [...dispatchItems, ...campaignItems].sort((a, b) => {
      const timeA = (a.sentAt ?? a.createdAt).getTime()
      const timeB = (b.sentAt ?? b.createdAt).getTime()
      return timeB - timeA
    })

    const skip = (page - 1) * pageSize
    return {
      items: merged.slice(skip, skip + pageSize),
      totalItems: merged.length,
    }
  }

  async findPreviewBySource(
    source: BackofficeUnifiedEmailSource,
    id: string
  ): Promise<BackofficeEmailDispatchPreviewRecord | null> {
    if (source === "dispatch") {
      const row = await prisma.backofficeEmailDispatch.findUnique({
        where: { id },
        select: {
          id: true,
          recipientEmail: true,
          recipientKind: true,
          provider: true,
          category: true,
          subject: true,
          htmlContent: true,
          textContent: true,
          templateName: true,
          status: true,
          errorMessage: true,
          resendEmailId: true,
          sentAt: true,
          deliveredAt: true,
          openedAt: true,
          clickedAt: true,
          bouncedAt: true,
          complainedAt: true,
          createdAt: true,
          events: {
            select: {
              id: true,
              type: true,
              occurredAt: true,
              metadata: true,
            },
            orderBy: { occurredAt: "desc" },
            take: 25,
          },
        },
      })

      if (!row) return null

      return {
        id: row.id,
        source: "dispatch",
        recipientEmail: row.recipientEmail,
        recipientKind: row.recipientKind,
        provider: row.provider,
        category: row.category,
        subject: row.subject,
        htmlContent: row.htmlContent,
        textContent: row.textContent,
        templateName: row.templateName,
        campaignName: null,
        status: row.status,
        errorMessage: row.errorMessage,
        resendEmailId: row.resendEmailId,
        sentAt: row.sentAt,
        deliveredAt: row.deliveredAt,
        openedAt: row.openedAt,
        clickedAt: row.clickedAt,
        bouncedAt: row.bouncedAt,
        complainedAt: row.complainedAt,
        createdAt: row.createdAt,
        events: row.events.map((event): BackofficeUnifiedEmailEventItem => ({
          id: event.id,
          type: event.type,
          occurredAt: event.occurredAt,
          metadata: toMetadataRecord(event.metadata),
        })),
      }
    }

    const row = await prisma.backofficeEmailLog.findUnique({
      where: { id },
      select: {
        id: true,
        recipientEmail: true,
        status: true,
        errorMessage: true,
        resendEmailId: true,
        sentAt: true,
        deliveredAt: true,
        openedAt: true,
        clickedAt: true,
        bouncedAt: true,
        complainedAt: true,
        createdAt: true,
        campaign: {
          select: {
            name: true,
            resendTemplateName: true,
          },
        },
        dispatch: {
          select: {
            templateSubjectSnapshot: true,
            templateHtmlSnapshot: true,
          },
        },
        events: {
          select: {
            id: true,
            type: true,
            occurredAt: true,
            metadata: true,
          },
          orderBy: { occurredAt: "desc" },
          take: 25,
        },
      },
    })

    if (!row) return null

    return {
      id: row.id,
      source: "campaign_log",
      recipientEmail: row.recipientEmail,
      recipientKind: "account",
      provider: "resend",
      category: "campaign",
      subject: row.dispatch.templateSubjectSnapshot || row.campaign.name,
      htmlContent: row.dispatch.templateHtmlSnapshot,
      textContent: null,
      templateName: row.campaign.resendTemplateName,
      campaignName: row.campaign.name,
      status: row.status,
      errorMessage: row.errorMessage,
      resendEmailId: row.resendEmailId,
      sentAt: row.sentAt,
      deliveredAt: row.deliveredAt,
      openedAt: row.openedAt,
      clickedAt: row.clickedAt,
      bouncedAt: row.bouncedAt,
      complainedAt: row.complainedAt,
      createdAt: row.createdAt,
      events: row.events.map((event): BackofficeUnifiedEmailEventItem => ({
        id: event.id,
        type: event.type,
        occurredAt: event.occurredAt,
        metadata: toMetadataRecord(event.metadata),
      })),
    }
  }
}

export const backofficeEmailDispatchLogsRepository = new BackofficeEmailDispatchLogsRepository()
