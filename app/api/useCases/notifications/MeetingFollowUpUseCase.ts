import { Output } from "@/lib/output";
import { MEETING_FOLLOW_UP_DAYS } from "@/lib/lead-meeting";
import { getFullUrl } from "@/lib/utils/app-url";
import {
  meetingFollowUpRepository,
  type MeetingFollowUpLeadRow,
} from "@/app/api/infra/data/repositories/meetingFollowUp/MeetingFollowUpRepository";
import { notificationService } from "@/app/api/services/notifications/NotificationService";
import { emailService } from "@/lib/services/EmailService";

type DigestRecipientRole = "closer" | "master";

type DigestGroup = {
  teamId: string;
  recipientProfileId: string;
  role: DigestRecipientRole;
  leads: MeetingFollowUpLeadRow[];
};

function addLeadToGroup(
  map: Map<string, DigestGroup>,
  key: string,
  base: Omit<DigestGroup, "leads">,
  lead: MeetingFollowUpLeadRow,
) {
  const existing = map.get(key);
  if (existing) {
    existing.leads.push(lead);
    return;
  }
  map.set(key, {
    ...base,
    leads: [lead],
  });
}

function buildDigestGroups(
  leads: MeetingFollowUpLeadRow[],
  teamMasterById: Map<string, { masterId: string; name: string }>,
): DigestGroup[] {
  const closerGroups = new Map<string, DigestGroup>();
  const masterGroups = new Map<string, DigestGroup>();

  for (const lead of leads) {
    if (lead.closerId) {
      addLeadToGroup(
        closerGroups,
        `${lead.teamId}:${lead.closerId}:closer`,
        {
          teamId: lead.teamId,
          recipientProfileId: lead.closerId,
          role: "closer",
        },
        lead,
      );
    }

    const team = teamMasterById.get(lead.teamId);
    if (team?.masterId) {
      addLeadToGroup(
        masterGroups,
        `${lead.teamId}:${team.masterId}:master`,
        {
          teamId: lead.teamId,
          recipientProfileId: team.masterId,
          role: "master",
        },
        lead,
      );
    }
  }

  return [...closerGroups.values(), ...masterGroups.values()].filter(
    (group) => group.leads.length > 0,
  );
}

export class MeetingFollowUpUseCase {
  async processDigests(): Promise<Output> {
    try {
      const now = new Date();
      const cutoff = new Date(now.getTime() - MEETING_FOLLOW_UP_DAYS * 24 * 60 * 60 * 1000);
      const digestDate = meetingFollowUpRepository.getDigestDateKey(now);

      const leads = await meetingFollowUpRepository.findLeadsRequiringFollowUp(cutoff);
      if (leads.length === 0) {
        return new Output(true, [], [], { processedRecipients: 0, emailsSent: 0, skippedByThrottle: 0 });
      }

      const teamIds = Array.from(new Set(leads.map((lead) => lead.teamId)));
      const teams = await meetingFollowUpRepository.findTeamsMasterIds(teamIds);
      const teamMasterById = new Map(
        teams.map((team) => [team.id, { masterId: team.masterId, name: team.name }] as const),
      );

      const groups = buildDigestGroups(leads, teamMasterById);
      const recipientIds = Array.from(new Set(groups.map((group) => group.recipientProfileId)));
      const profiles = await meetingFollowUpRepository.findRecipientProfiles(recipientIds);
      const profileById = new Map(profiles.map((profile) => [profile.id, profile] as const));

      let processedRecipients = 0;
      let emailsSent = 0;
      let skippedByThrottle = 0;

      for (const group of groups) {
        const canSend = await meetingFollowUpRepository.canSendDigestEmail(
          group.recipientProfileId,
          group.teamId,
          now,
        );

        if (!canSend) {
          skippedByThrottle += 1;
          continue;
        }

        const teamName = teamMasterById.get(group.teamId)?.name ?? "Time";
        const profile = profileById.get(group.recipientProfileId);
        const recipientName = profile?.fullName?.trim() || profile?.email || "Usuário";
        const crmUrl = profile?.supabaseId
          ? getFullUrl(`/${profile.supabaseId}/board`)
          : getFullUrl("/");

        for (const lead of group.leads) {
          await notificationService.createMeetingFollowUpDigestNotification({
            teamId: group.teamId,
            recipientProfileId: group.recipientProfileId,
            leadCount: 1,
            role: group.role,
            leadId: lead.id,
            leadCode: lead.leadCode,
            leadName: lead.name,
          });
        }

        await meetingFollowUpRepository.createDigestLog({
          recipientProfileId: group.recipientProfileId,
          teamId: group.teamId,
          digestDate,
          leadCount: group.leads.length,
          sentAt: now,
          channel: "in_app",
        });

        if (profile?.email) {
          await emailService.sendMeetingFollowUpDigestEmail({
            profileId: group.recipientProfileId,
            teamId: group.teamId,
            to: profile.email,
            recipientName,
            leadCount: group.leads.length,
            role: group.role,
            teamName,
            crmUrl,
          });

          await meetingFollowUpRepository.createDigestLog({
            recipientProfileId: group.recipientProfileId,
            teamId: group.teamId,
            digestDate,
            leadCount: group.leads.length,
            sentAt: now,
            channel: "email",
          });

          emailsSent += 1;
        }

        processedRecipients += 1;
      }

      return new Output(true, [], [], { processedRecipients, emailsSent, skippedByThrottle });
    } catch (error) {
      console.error("[MeetingFollowUpUseCase][processDigests] Erro:", error);
      return new Output(false, [], ["Erro ao processar digest de reuniões pendentes"], null);
    }
  }
}

export const meetingFollowUpUseCase = new MeetingFollowUpUseCase();
