import { prisma } from "@/app/api/infra/data/prisma";
import { withLeadAuditContext } from "@/lib/leads/lead-audit-context";

export type DueMeetingScheduleRow = {
  id: string;
  date: Date;
  meetingLink: string | null;
  lead: {
    id: string;
    leadCode: string;
    name: string;
    teamId: string | null;
    managerId: string;
    assignedTo: string | null;
    closerId: string | null;
  };
};

export class MeetingReminderRepository {
  async findSchedulesDueForReminder(windowStart: Date, windowEnd: Date) {
    return prisma.leadsSchedule.findMany({
      where: {
        reminder30MinSentAt: null,
        date: {
          gte: windowStart,
          lte: windowEnd,
        },
      },
      select: {
        id: true,
        date: true,
        meetingLink: true,
        lead: {
          select: {
            id: true,
            leadCode: true,
            name: true,
            teamId: true,
            managerId: true,
            assignedTo: true,
            closerId: true,
          },
        },
      },
    });
  }

  async findTeamMemberProfileIds(teamId: string, profileIds: string[]) {
    if (profileIds.length === 0) return [];

    const members = await prisma.teamMember.findMany({
      where: {
        teamId,
        profileId: { in: profileIds },
      },
      select: { profileId: true },
    });

    return members.map((member) => member.profileId);
  }

  /** Lembrete automático (cron): não há usuário autenticado, então o autor é nulo. */
  async markReminderSent(scheduleId: string, sentAt: Date) {
    await withLeadAuditContext({ actorProfileId: null, source: "cron" }, (tx) =>
      tx.leadsSchedule.update({
        where: { id: scheduleId },
        data: { reminder30MinSentAt: sentAt },
      }),
    );
  }

  async findSchedulesDueFor5MinReminder(windowStart: Date, windowEnd: Date) {
    return prisma.leadsSchedule.findMany({
      where: {
        date: {
          gte: windowStart,
          lte: windowEnd,
        },
      },
      select: {
        id: true,
        date: true,
        meetingLink: true,
        lead: {
          select: {
            id: true,
            leadCode: true,
            name: true,
            teamId: true,
            managerId: true,
            assignedTo: true,
            closerId: true,
          },
        },
      },
    });
  }
}

export const meetingReminderRepository = new MeetingReminderRepository();
