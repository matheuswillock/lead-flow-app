export function buildGoogleCalendarEventUrl(
  eventId: string | null | undefined,
  calendarId: string | null | undefined
): string | null {
  if (!eventId?.trim() || !calendarId?.trim()) return null;

  const url = new URL("https://calendar.google.com/calendar/event");
  url.searchParams.set("eid", Buffer.from(`${eventId} ${calendarId}`).toString("base64"));
  return url.toString();
}
