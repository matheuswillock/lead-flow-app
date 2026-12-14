import { describe, expect, it, mock } from "bun:test";

mock.module("server-only", () => ({}));

const { meetingFollowUpRepository } = await import(
  "@/app/api/infra/data/repositories/meetingFollowUp/MeetingFollowUpRepository"
);
const { notificationService } = await import(
  "@/app/api/services/notifications/NotificationService"
);
const { emailService } = await import("@/lib/services/EmailService");
const { MeetingFollowUpUseCase } = await import("./MeetingFollowUpUseCase");

describe("MeetingFollowUpUseCase", () => {
  it("cria 1 notificação por lead pendente com leadId, leadCode e leadName no metadata", async () => {
    const origFindLeads = meetingFollowUpRepository.findLeadsRequiringFollowUp.bind(meetingFollowUpRepository);
    const origFindTeams = meetingFollowUpRepository.findTeamsMasterIds.bind(meetingFollowUpRepository);
    const origFindProfiles = meetingFollowUpRepository.findRecipientProfiles.bind(meetingFollowUpRepository);
    const origCanSend = meetingFollowUpRepository.canSendDigestEmail.bind(meetingFollowUpRepository);
    const origCreateLog = meetingFollowUpRepository.createDigestLog.bind(meetingFollowUpRepository);
    const origCreateNotif = notificationService.createMeetingFollowUpDigestNotification.bind(notificationService);
    const origSendEmail = emailService.sendMeetingFollowUpDigestEmail.bind(emailService);

    const notifCalls: unknown[] = [];
    const emailCalls: unknown[] = [];

    meetingFollowUpRepository.findLeadsRequiringFollowUp = mock(async () => [
      {
        id: "lead-1",
        name: "Ana Costa",
        leadCode: "L-1001",
        teamId: "team-1",
        closerId: "closer-1",
        managerId: "master-1",
        meetingDate: new Date("2026-12-01T12:00:00.000Z"),
      },
      {
        id: "lead-2",
        name: "Bruno Lima",
        leadCode: "L-1002",
        teamId: "team-1",
        closerId: "closer-1",
        managerId: "master-1",
        meetingDate: new Date("2026-12-02T12:00:00.000Z"),
      },
    ]);
    meetingFollowUpRepository.findTeamsMasterIds = mock(async () => [
      { id: "team-1", masterId: "master-1", name: "Comercial" },
    ]);
    meetingFollowUpRepository.findRecipientProfiles = mock(async () => [
      { id: "closer-1", email: "closer@test.com", fullName: "Carlos Closer", supabaseId: "sb-closer" },
      { id: "master-1", email: "master@test.com", fullName: "Maria Master", supabaseId: "sb-master" },
    ]);
    meetingFollowUpRepository.canSendDigestEmail = mock(async () => true);
    meetingFollowUpRepository.createDigestLog = mock(async () => undefined);
    notificationService.createMeetingFollowUpDigestNotification = mock(async (input) => {
      notifCalls.push(input);
      return { createdCount: 1 };
    });
    emailService.sendMeetingFollowUpDigestEmail = mock(async (input) => {
      emailCalls.push(input);
      return { success: true };
    }) as unknown as typeof emailService.sendMeetingFollowUpDigestEmail;

    const origEnvAppUrl = process.env.NEXT_PUBLIC_APP_URL;
    process.env.NEXT_PUBLIC_APP_URL = "https://app.corretorstudio.test";

    try {
      const useCase = new MeetingFollowUpUseCase();
      const output = await useCase.processDigests();

      expect(output.isValid).toBe(true);
      // 2 leads * 2 recipients (closer + master) = 4 in-app notifications with direct lead metadata
      expect(notifCalls).toHaveLength(4);
      expect(notifCalls).toContainEqual({
        teamId: "team-1",
        recipientProfileId: "closer-1",
        leadCount: 1,
        role: "closer",
        leadId: "lead-1",
        leadCode: "L-1001",
        leadName: "Ana Costa",
      });
      expect(notifCalls).toContainEqual({
        teamId: "team-1",
        recipientProfileId: "closer-1",
        leadCount: 1,
        role: "closer",
        leadId: "lead-2",
        leadCode: "L-1002",
        leadName: "Bruno Lima",
      });

      // Emails stay grouped per recipient (1 for closer, 1 for master)
      expect(emailCalls).toHaveLength(2);
    } finally {
      if (origEnvAppUrl === undefined) {
        delete process.env.NEXT_PUBLIC_APP_URL;
      } else {
        process.env.NEXT_PUBLIC_APP_URL = origEnvAppUrl;
      }
      meetingFollowUpRepository.findLeadsRequiringFollowUp = origFindLeads;
      meetingFollowUpRepository.findTeamsMasterIds = origFindTeams;
      meetingFollowUpRepository.findRecipientProfiles = origFindProfiles;
      meetingFollowUpRepository.canSendDigestEmail = origCanSend;
      meetingFollowUpRepository.createDigestLog = origCreateLog;
      notificationService.createMeetingFollowUpDigestNotification = origCreateNotif;
      emailService.sendMeetingFollowUpDigestEmail = origSendEmail;
    }
  });
});
