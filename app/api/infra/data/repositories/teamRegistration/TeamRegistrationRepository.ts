import { Prisma } from "@prisma/client"
import { prisma } from "@/app/api/infra/data/prisma"
import type {
  CreateRegistrationLinkParams,
  CreateRegistrationRequestParams,
  EmailUsage,
  ITeamRegistrationRepository,
  PublicRegistrationLinkRecord,
  RegistrationLinkRecord,
  RegistrationRequestRecord,
  ReviewRegistrationRequestParams,
} from "./ITeamRegistrationRepository"

const LINK_SELECT = {
  id: true,
  token: true,
  teamId: true,
  expiresAt: true,
  _count: { select: { requests: true } },
} satisfies Prisma.TeamRegistrationLinkSelect

const REQUEST_SELECT = {
  id: true,
  teamId: true,
  fullName: true,
  email: true,
  phone: true,
  createdAt: true,
} satisfies Prisma.TeamRegistrationRequestSelect

function toLinkRecord(
  link: Prisma.TeamRegistrationLinkGetPayload<{ select: typeof LINK_SELECT }>
): RegistrationLinkRecord {
  const { _count, ...record } = link
  return { ...record, receivedCount: _count.requests }
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002"
}

export class TeamRegistrationRepository implements ITeamRegistrationRepository {
  async createLink(params: CreateRegistrationLinkParams): Promise<RegistrationLinkRecord> {
    return toLinkRecord(await prisma.teamRegistrationLink.create({ data: params, select: LINK_SELECT }))
  }

  async findActiveLinks(accountId: string, now: Date): Promise<RegistrationLinkRecord[]> {
    const links = await prisma.teamRegistrationLink.findMany({
      where: { accountId, canceledAt: null, expiresAt: { gt: now } },
      select: LINK_SELECT,
      orderBy: { createdAt: "desc" },
    })
    return links.map(toLinkRecord)
  }

  async findLinkTeamId(linkId: string, accountId: string): Promise<string | null> {
    const link = await prisma.teamRegistrationLink.findFirst({
      where: { id: linkId, accountId },
      select: { teamId: true },
    })
    return link?.teamId ?? null
  }

  async cancelLink(linkId: string): Promise<void> {
    await prisma.teamRegistrationLink.updateMany({
      where: { id: linkId, canceledAt: null },
      data: { canceledAt: new Date() },
    })
  }

  async findPublicLink(token: string): Promise<PublicRegistrationLinkRecord | null> {
    const link = await prisma.teamRegistrationLink.findUnique({
      where: { token },
      select: {
        id: true,
        accountId: true,
        teamId: true,
        expiresAt: true,
        canceledAt: true,
        team: {
          select: { deletedAt: true, masterId: true, master: { select: { fullName: true } } },
        },
      },
    })
    // Time excluído ou transferido para outra conta: o link antigo não pode mais receber cadastros.
    if (!link || link.team.deletedAt || link.team.masterId !== link.accountId) return null
    const { team, ...record } = link
    return { ...record, accountName: team.master.fullName ?? "" }
  }

  async countPendingRequests(linkId: string): Promise<number> {
    return prisma.teamRegistrationRequest.count({ where: { linkId, status: "pending" } })
  }

  async createRequest(params: CreateRegistrationRequestParams): Promise<void> {
    try {
      await prisma.teamRegistrationRequest.create({ data: params, select: { id: true } })
    } catch (error) {
      if (!isUniqueViolation(error)) throw error
    }
  }

  async findPendingRequests(accountId: string): Promise<RegistrationRequestRecord[]> {
    return prisma.teamRegistrationRequest.findMany({
      where: { accountId, status: "pending", team: { deletedAt: null } },
      select: REQUEST_SELECT,
      orderBy: { createdAt: "desc" },
    })
  }

  async findPendingRequest(requestId: string, accountId: string): Promise<RegistrationRequestRecord | null> {
    return prisma.teamRegistrationRequest.findFirst({
      where: { id: requestId, accountId, status: "pending" },
      select: REQUEST_SELECT,
    })
  }

  async reviewRequest(params: ReviewRegistrationRequestParams): Promise<boolean> {
    const { count } = await prisma.teamRegistrationRequest.updateMany({
      where: { id: params.requestId, accountId: params.accountId, status: "pending" },
      data: {
        status: params.decision,
        reviewedByProfileId: params.reviewerProfileId,
        reviewedAt: new Date(),
      },
    })
    return count === 1
  }

  async reopenRequest(requestId: string): Promise<void> {
    await prisma.teamRegistrationRequest.update({
      where: { id: requestId },
      data: { status: "pending", reviewedByProfileId: null, reviewedAt: null },
      select: { id: true },
    })
  }

  async findEmailUsage(emails: string[]): Promise<EmailUsage[]> {
    if (emails.length === 0) return []
    const [profiles, pendingActions, pendingOperators] = await Promise.all([
      prisma.profile.findMany({
        where: { email: { in: emails, mode: "insensitive" } },
        select: { id: true, email: true, managerId: true, isMaster: true },
      }),
      prisma.pendingAction.findMany({
        where: {
          actionType: "add_user",
          status: { in: ["pending", "failed"] },
          OR: emails.map((email) => ({ payload: { path: ["email"], equals: email } })),
        },
        select: { masterId: true, payload: true },
      }),
      prisma.pendingOperator.findMany({
        where: { email: { in: emails, mode: "insensitive" }, operatorCreated: false },
        select: { email: true, managerId: true },
      }),
    ])
    return [
      ...profiles.map((profile) => ({
        email: profile.email.toLowerCase(),
        profileId: profile.id,
        ownerAccountId: profile.isMaster ? profile.id : profile.managerId,
      })),
      ...pendingActions.flatMap(({ masterId, payload }) =>
        payload && typeof payload === "object" && !Array.isArray(payload) && typeof payload.email === "string"
          ? [{ email: payload.email.toLowerCase(), profileId: null, ownerAccountId: masterId }]
          : []
      ),
      ...pendingOperators.map((operator) => ({
        email: operator.email.toLowerCase(),
        profileId: null,
        ownerAccountId: operator.managerId,
      })),
    ]
  }
}

export const teamRegistrationRepository = new TeamRegistrationRepository()
