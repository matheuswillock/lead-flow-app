import type { GoogleOAuthConnection } from "@prisma/client";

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
  email: string | null;
  assigneeEmail: string | null;
  closerEmail: string | null;
  closerProfileId: string | null;
  closerSupabaseId: string | null;
  closerGoogleConnection: GoogleOAuthConnection | null;
};

export type ScheduleForScheduleShare = {
  id: string;
  date: Date;
  meetingTitle: string | null;
  meetingLink: string | null;
  meetingType: string | null;
  publicShareTokenHash: string | null;
  publicShareExpiresAt: Date | null;
  extraGuests: string[];
  googleEventId: string | null;
  googleCalendarId: string | null;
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
  rsvpLink: {
    id: string;
    attendeeEmail: string;
    responseStatus: string | null;
  } | null;
};

export interface IScheduleShareRepository {
  findLeadForShare(leadId: string): Promise<LeadForScheduleShare | null>;
  findScheduleByLeadId(leadId: string): Promise<ScheduleForScheduleShare | null>;
  updateScheduleShare(id: string, data: {
    publicShareTokenHash: string;
    publicShareExpiresAt: Date;
  }): Promise<void>;
  findPublicScheduleByTokenHash(
    tokenHash: string,
    rsvpTokenHash?: string,
  ): Promise<PublicScheduleShareRecord | null>;
  findPublicScheduleById(scheduleId: string): Promise<PublicScheduleShareRecord | null>;
  recordPublicInteraction(input: {
    scheduleId: string;
    eventType: "open" | "click";
    idempotencyKey: string;
  }): Promise<void>;
  createOrReplaceRsvpLink(input: {
    scheduleId: string;
    attendeeEmail: string;
    attendeeName: string | null;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<boolean>;
  recordRsvp(input: {
    scheduleId: string;
    rsvpLinkId: string;
    response: "yes" | "maybe" | "no";
    idempotencyKey: string;
  }): Promise<boolean>;
  claimPendingRsvpEvents(limit: number): Promise<Array<{
    id: string;
    attemptCount: number;
    payload: unknown;
    rsvpLink: {
      attendeeEmail: string;
      schedule: {
        googleEventId: string | null;
        googleCalendarId: string | null;
        lead: {
          closer: {
            id: string;
            supabaseId: string | null;
            timezone: string | null;
            googleConnection: GoogleOAuthConnection | null;
          } | null;
        };
      };
    } | null;
  }>>;
  finishPublicEvent(id: string): Promise<void>;
  retryPublicEvent(id: string, error: string, nextAttemptAt: Date, terminal: boolean): Promise<void>;
}
