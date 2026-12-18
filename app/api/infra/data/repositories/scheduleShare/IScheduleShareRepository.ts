export type LeadForScheduleShare = {
  id: string;
  teamId: string | null;
  name: string;
  meetingDate: Date | null;
  meetingTitle: string | null;
  meetingLink: string | null;
  meetingType: string | null;
  closerTimezone: string | null;
  isTransfer: boolean;
};

export type ScheduleForScheduleShare = {
  id: string;
  date: Date;
  meetingTitle: string | null;
  meetingLink: string | null;
  meetingType: string | null;
  publicShareTokenHash: string | null;
  publicShareExpiresAt: Date | null;
};

export type PublicScheduleShareRecord = {
  id: string;
  date: Date;
  meetingTitle: string | null;
  meetingLink: string | null;
  meetingType: string | null;
  publicShareTokenHash: string | null;
  publicShareExpiresAt: Date | null;
  googleEventId: string | null;
  googleCalendarId: string | null;
  leadName: string;
  leadMeetingDate: Date | null;
  leadMeetingTitle: string | null;
  leadMeetingLink: string | null;
  leadMeetingType: string | null;
  closerTimezone: string | null;
  leadIsTransfer: boolean;
};

export interface IScheduleShareRepository {
  findLeadForShare(leadId: string): Promise<LeadForScheduleShare | null>;
  findScheduleByLeadId(leadId: string): Promise<ScheduleForScheduleShare | null>;
  updateScheduleShare(id: string, data: {
    publicShareTokenHash: string;
    publicShareExpiresAt: Date;
  }): Promise<void>;
  findPublicScheduleByTokenHash(tokenHash: string): Promise<PublicScheduleShareRecord | null>;
  findPublicScheduleById(scheduleId: string): Promise<PublicScheduleShareRecord | null>;
}
