export type ScheduleShareSummary = {
  leadId: string;
  leadName: string;
  meetingTitle: string;
  meetingDate: string;
  meetingType: string;
  expiresAt: string;
  timezone: string;
  isPreSchedule: boolean;
};

export type PublicScheduleShareResult = {
  leadName: string;
  meetingTitle: string;
  meetingDate: string;
  meetingType: string;
  expiresAt: string;
  availableAt: string;
  calendarEventUrl: string | null;
  timezone: string;
  joinAllowed: boolean;
  meetingLink: string | null;
  canRespondToRsvp: boolean;
  rsvpStatus: "yes" | "maybe" | "no" | null;
  isPreSchedule: boolean;
};

export interface IScheduleShareService {
  getExistingPublicShare(input: {
    leadId: string;
    teamId: string;
  }): Promise<{
    publicUrl: string | null;
    expiresAt: string | null;
  }>;
  createPublicShare(input: {
    leadId: string;
    teamId: string;
    actorProfileId: string;
  }): Promise<{
    publicUrl: string;
    expiresAt: string;
    summary: ScheduleShareSummary;
  }>;
  getPublicShare(token: string): Promise<PublicScheduleShareResult>;
  recordPublicInteraction(input: {
    token: string;
    eventType: "open" | "click";
    idempotencyKey: string;
  }): Promise<void>;
  recordPublicRsvp(input: {
    token: string;
    response: "yes" | "maybe" | "no";
    idempotencyKey: string;
  }): Promise<void>;
  processPendingRsvpEvents(): Promise<{ processed: number; retried: number }>;
}
