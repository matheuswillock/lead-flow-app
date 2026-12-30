import type { StudioMeetRoomStatus } from "@prisma/client";
import { prisma } from "../../prisma";
import { withLeadAuditContext, type LeadAuditContext } from "@/lib/leads/lead-audit-context";
import type {
  IScheduleShareRepository,
  LeadForScheduleShare,
  PublicScheduleShareRecord,
  ScheduleForScheduleShare,
} from "./IScheduleShareRepository";

const PUBLIC_SCHEDULE_SELECT = {
  id: true,
  date: true,
  meetingTitle: true,
  meetingLink: true,
  meetingType: true,
  publicShareTokenHash: true,
  publicShareExpiresAt: true,
  googleEventId: true,
  googleCalendarId: true,
  inviteDispatchLastPayload: true,
  lead: {
    select: {
      id: true,
      teamId: true,
      managerId: true,
      name: true,
      meetingDate: true,
      meetingTitle: true,
      meetingLink: true,
      meetingType: true,
      isTransfer: true,
      studioMeetRooms: {
        where: { status: { in: ["scheduled", "live"] as StudioMeetRoomStatus[] } },
        orderBy: { startsAt: "desc" },
        take: 1,
        select: { code: true },
      },
      closer: {
        select: {
          id: true,
          timezone: true,
          googleConnection: {
            select: {
              googleEmail: true,
            },
          },
        },
      },
    },
  },
} as const;

function extractGoogleHtmlLink(payload: unknown): string | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  const raw = (payload as Record<string, unknown>).htmlLink;
  return typeof raw === "string" ? raw : null;
}

function mapPublicScheduleRecord(schedule: {
  id: string;
  date: Date;
  meetingTitle: string | null;
  meetingLink: string | null;
  meetingType: string | null;
  publicShareTokenHash: string | null;
  publicShareExpiresAt: Date | null;
  googleEventId: string | null;
  googleCalendarId: string | null;
  inviteDispatchLastPayload: unknown;
  lead: {
    id: string;
    teamId: string | null;
    managerId: string;
    name: string;
    meetingDate: Date | null;
    meetingTitle: string | null;
    meetingLink: string | null;
    meetingType: string | null;
    isTransfer: boolean;
    studioMeetRooms: Array<{ code: string }>;
    closer: {
      id: string;
      timezone: string | null;
      googleConnection: { googleEmail: string } | null;
    } | null;
  };
}): PublicScheduleShareRecord {
  return {
    id: schedule.id,
    date: schedule.date,
    meetingTitle: schedule.meetingTitle,
    meetingLink: schedule.meetingLink,
    meetingType: schedule.meetingType,
    publicShareTokenHash: schedule.publicShareTokenHash,
    publicShareExpiresAt: schedule.publicShareExpiresAt,
    googleEventId: schedule.googleEventId,
    googleCalendarId: schedule.googleCalendarId,
    googleHtmlLink: extractGoogleHtmlLink(schedule.inviteDispatchLastPayload),
    closerGoogleEmail: schedule.lead.closer?.googleConnection?.googleEmail ?? null,
    leadId: schedule.lead.id,
    leadTeamId: schedule.lead.teamId,
    leadManagerId: schedule.lead.managerId,
    closerProfileId: schedule.lead.closer?.id ?? null,
    studioMeetRoomCode: schedule.lead.studioMeetRooms[0]?.code ?? null,
    leadName: schedule.lead.name,
    leadMeetingDate: schedule.lead.meetingDate,
    leadMeetingTitle: schedule.lead.meetingTitle,
    leadMeetingLink: schedule.lead.meetingLink,
    leadMeetingType: schedule.lead.meetingType,
    closerTimezone: schedule.lead.closer?.timezone ?? null,
    leadIsTransfer: schedule.lead.isTransfer === true,
    rsvpLink: null,
  };
}

export class ScheduleShareRepository implements IScheduleShareRepository {
  async findLeadForShare(leadId: string): Promise<LeadForScheduleShare | null> {
    const lead = await prisma.lead.findUnique({
      where: { id: leadId },
      select: {
        id: true,
        teamId: true,
        name: true,
        meetingDate: true,
        meetingTitle: true,
        meetingLink: true,
        meetingType: true,
        email: true,
        isTransfer: true,
        closer: {
          select: {
            id: true,
            supabaseId: true,
            googleConnection: true,
            email: true,
            timezone: true,
          },
        },
        assignee: { select: { email: true } },
      },
    });

    if (!lead) return null;

    return {
      id: lead.id,
      teamId: lead.teamId,
      name: lead.name,
      meetingDate: lead.meetingDate,
      meetingTitle: lead.meetingTitle,
      meetingLink: lead.meetingLink,
      meetingType: lead.meetingType,
      closerTimezone: lead.closer?.timezone ?? null,
      isTransfer: lead.isTransfer === true,
      email: lead.email,
      assigneeEmail: lead.assignee?.email ?? null,
      closerEmail: lead.closer?.email ?? null,
      closerProfileId: lead.closer?.id ?? null,
      closerSupabaseId: lead.closer?.supabaseId ?? null,
      closerGoogleConnection: lead.closer?.googleConnection ?? null,
    };
  }

  async findScheduleByLeadId(leadId: string): Promise<ScheduleForScheduleShare | null> {
    return prisma.leadsSchedule.findUnique({
      where: { leadId },
      select: {
        id: true,
        date: true,
        meetingTitle: true,
        meetingLink: true,
        meetingType: true,
        publicShareTokenHash: true,
        publicShareExpiresAt: true,
        extraGuests: true,
        googleEventId: true,
        googleCalendarId: true,
      },
    });
  }

  async updateScheduleShare(id: string, data: {
    publicShareTokenHash: string;
    publicShareExpiresAt: Date;
  }, audit: LeadAuditContext): Promise<void> {
    await withLeadAuditContext(audit, (tx) =>
      tx.leadsSchedule.update({
        where: { id },
        data,
      }),
    );
  }

  async findPublicScheduleByTokenHash(
    tokenHash: string,
    rsvpTokenHash = tokenHash,
  ): Promise<PublicScheduleShareRecord | null> {
    const schedule = await prisma.leadsSchedule.findFirst({
      where: { publicShareTokenHash: tokenHash },
      select: PUBLIC_SCHEDULE_SELECT,
    });

    if (!schedule) {
      const rsvpLink = await prisma.publicScheduleRsvpLink.findUnique({
        where: { tokenHash: rsvpTokenHash },
        select: {
          id: true,
          attendeeEmail: true,
          responseStatus: true,
          expiresAt: true,
          scheduleId: true,
        },
      });
      if (!rsvpLink || rsvpLink.expiresAt.getTime() <= Date.now()) return null;
      const publicSchedule = await this.findPublicScheduleById(rsvpLink.scheduleId);
      return publicSchedule
        ? {
            ...publicSchedule,
            rsvpLink: {
              id: rsvpLink.id,
              attendeeEmail: rsvpLink.attendeeEmail,
              responseStatus: rsvpLink.responseStatus,
            },
          }
        : null;
    }

    return mapPublicScheduleRecord(schedule);
  }

  async findPublicScheduleById(scheduleId: string): Promise<PublicScheduleShareRecord | null> {
    const schedule = await prisma.leadsSchedule.findUnique({
      where: { id: scheduleId },
      select: PUBLIC_SCHEDULE_SELECT,
    });
    if (!schedule) return null;
    return mapPublicScheduleRecord(schedule);
  }

  async recordPublicInteraction(input: {
    scheduleId: string;
    eventType: "open" | "click";
    idempotencyKey: string;
  }): Promise<void> {
    await prisma.publicScheduleEventOutbox.createMany({
      data: [{
        scheduleId: input.scheduleId,
        eventType: input.eventType,
        idempotencyKey: input.idempotencyKey,
        payload: { eventType: input.eventType },
        status: "processed",
      }],
      skipDuplicates: true,
    });
  }

  async createOrReplaceRsvpLink(input: {
    scheduleId: string;
    attendeeEmail: string;
    attendeeName: string | null;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<boolean> {
    const result = await prisma.publicScheduleRsvpLink.createMany({
      data: [input],
      skipDuplicates: true,
    });
    if (result.count === 1) return true;

    const existing = await prisma.publicScheduleRsvpLink.findUnique({
      where: {
        scheduleId_attendeeEmail: {
          scheduleId: input.scheduleId,
          attendeeEmail: input.attendeeEmail,
        },
      },
      select: { id: true },
    });
    if (!existing) return false;

    await prisma.publicScheduleRsvpLink.update({
      where: { id: existing.id },
      data: {
        attendeeName: input.attendeeName,
        tokenHash: input.tokenHash,
        expiresAt: input.expiresAt,
      },
    });
    return true;
  }

  async recordRsvp(input: {
    scheduleId: string;
    rsvpLinkId: string;
    response: "yes" | "maybe" | "no";
    idempotencyKey: string;
  }): Promise<boolean> {
    return prisma.$transaction(async (tx) => {
      const existing = await tx.publicScheduleEventOutbox.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
        select: { id: true },
      });
      if (existing) return false;

      const updated = await tx.publicScheduleRsvpLink.updateMany({
        where: {
          id: input.rsvpLinkId,
          scheduleId: input.scheduleId,
          expiresAt: { gt: new Date() },
        },
        data: { responseStatus: input.response, responseUpdatedAt: new Date() },
      });
      if (updated.count !== 1) throw new Error("Link RSVP inválido ou expirado.");

      await tx.publicScheduleEventOutbox.create({
        data: {
          scheduleId: input.scheduleId,
          rsvpLinkId: input.rsvpLinkId,
          eventType: "rsvp",
          idempotencyKey: input.idempotencyKey,
          payload: { response: input.response },
          status: "processed",
        },
      });
      return true;
    });
  }

  async claimPendingRsvpEvents(limit: number) {
    const now = new Date();
    const leaseExpiresAt = new Date(now.getTime() + 10 * 60_000);
    const due = await prisma.publicScheduleEventOutbox.findMany({
      where: {
        eventType: "rsvp",
        status: { in: ["pending", "processing"] },
        nextAttemptAt: { lte: now },
      },
      orderBy: { createdAt: "asc" },
      take: limit,
      select: { id: true },
    });
    const claimed = [];
    for (const event of due) {
      const result = await prisma.publicScheduleEventOutbox.updateMany({
        where: {
          id: event.id,
          status: { in: ["pending", "processing"] },
          nextAttemptAt: { lte: now },
        },
        data: { status: "processing", nextAttemptAt: leaseExpiresAt },
      });
      if (result.count !== 1) continue;
      claimed.push(event);
    }
    return claimed;
  }

  async finishPublicEvent(id: string): Promise<void> {
    await prisma.publicScheduleEventOutbox.update({
      where: { id },
      data: { status: "processed", lastError: null },
    });
  }

}

export const scheduleShareRepository = new ScheduleShareRepository();
