import { prisma } from "../../prisma";
import type {
  IScheduleShareRepository,
  LeadForScheduleShare,
  PublicScheduleShareRecord,
  ScheduleForScheduleShare,
} from "./IScheduleShareRepository";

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
  }): Promise<void> {
    await prisma.leadsSchedule.update({
      where: { id },
      data,
    });
  }

  async findPublicScheduleByTokenHash(
    tokenHash: string,
    rsvpTokenHash = tokenHash,
  ): Promise<PublicScheduleShareRecord | null> {
    const schedule = await prisma.leadsSchedule.findFirst({
      where: { publicShareTokenHash: tokenHash },
      select: {
        id: true,
        date: true,
        meetingTitle: true,
        meetingLink: true,
        meetingType: true,
        publicShareTokenHash: true,
        publicShareExpiresAt: true,
        googleEventId: true,
        googleCalendarId: true,
        lead: {
          select: {
            name: true,
            meetingDate: true,
            meetingTitle: true,
            meetingLink: true,
            meetingType: true,
            isTransfer: true,
            closer: {
              select: {
                timezone: true,
              },
            },
          },
        },
      },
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

  async findPublicScheduleById(scheduleId: string): Promise<PublicScheduleShareRecord | null> {
    const schedule = await prisma.leadsSchedule.findUnique({
      where: { id: scheduleId },
      select: {
        id: true,
        date: true,
        meetingTitle: true,
        meetingLink: true,
        meetingType: true,
        publicShareTokenHash: true,
        publicShareExpiresAt: true,
        googleEventId: true,
        googleCalendarId: true,
        lead: {
          select: {
            name: true,
            meetingDate: true,
            meetingTitle: true,
            meetingLink: true,
            meetingType: true,
            isTransfer: true,
            closer: { select: { timezone: true } },
          },
        },
      },
    });
    if (!schedule) return null;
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

    const replaced = await prisma.publicScheduleRsvpLink.updateMany({
      where: {
        scheduleId: input.scheduleId,
        attendeeEmail: input.attendeeEmail,
        expiresAt: { lte: new Date() },
      },
      data: {
        attendeeName: input.attendeeName,
        tokenHash: input.tokenHash,
        expiresAt: input.expiresAt,
        responseStatus: null,
        responseUpdatedAt: null,
      },
    });
    return replaced.count === 1;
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
      const row = await prisma.publicScheduleEventOutbox.findUnique({
        where: { id: event.id },
        select: {
          id: true,
          attemptCount: true,
          payload: true,
          rsvpLink: {
            select: {
              attendeeEmail: true,
              schedule: {
                select: {
                  googleEventId: true,
                  googleCalendarId: true,
                  lead: {
                    select: {
                      closer: {
                        select: {
                          id: true,
                          supabaseId: true,
                          timezone: true,
                          googleConnection: true,
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      });
      if (row) claimed.push(row);
    }
    return claimed;
  }

  async finishPublicEvent(id: string): Promise<void> {
    await prisma.publicScheduleEventOutbox.update({
      where: { id },
      data: { status: "processed", lastError: null },
    });
  }

  async retryPublicEvent(
    id: string,
    error: string,
    nextAttemptAt: Date,
    terminal: boolean,
  ): Promise<void> {
    await prisma.publicScheduleEventOutbox.update({
      where: { id },
      data: {
        status: terminal ? "failed" : "pending",
        attemptCount: { increment: 1 },
        nextAttemptAt,
        lastError: error.slice(0, 2000),
      },
    });
  }
}

export const scheduleShareRepository = new ScheduleShareRepository();
