import { ScheduleShareService } from "@/app/api/services/scheduleShare/ScheduleShareService";
import {
  getCalendarEventAttendees,
} from "@/app/api/services/googleCalendar/GoogleCalendarService";
import { emailService } from "@/lib/services/EmailService";
import { ScheduleShareUseCase } from "./ScheduleShareUseCase";

const scheduleShareService = new ScheduleShareService({
  sendRsvpEmail: (input) => emailService.sendMeetingRsvpEmail(input),
  getCalendarEventAttendees,
});

export const scheduleShareUseCase = new ScheduleShareUseCase(scheduleShareService);
