export type PublicScheduleShareData = {
  leadName: string;
  meetingTitle: string;
  meetingDate: string;
  meetingType: string;
  expiresAt: string;
  availableAt: string;
  timezone: string;
  joinAllowed: boolean;
  meetingLink: string | null;
  calendarEventUrl: string | null;
  canRespondToRsvp: boolean;
  rsvpStatus: "yes" | "maybe" | "no" | null;
  isPreSchedule: boolean;
};

export interface IPublicScheduleShareService {
  getSchedule(token: string): Promise<PublicScheduleShareData>;
  recordInteraction(token: string, eventType: "open" | "click", idempotencyKey: string): Promise<void>;
  respondToRsvp(
    token: string,
    response: "yes" | "maybe" | "no",
    idempotencyKey: string,
  ): Promise<void>;
}
