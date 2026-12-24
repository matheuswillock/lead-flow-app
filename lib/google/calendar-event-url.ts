function isValidGoogleCalendarHtmlLink(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" && (parsed.hostname === "www.google.com" || parsed.hostname === "calendar.google.com");
  } catch {
    return false;
  }
}

function isPlaceholderPrimaryCalendarId(calendarId: string | null | undefined): boolean {
  return !calendarId?.trim() || calendarId.trim().toLowerCase() === "primary";
}

export function buildGoogleCalendarEventUrl(
  eventId: string | null | undefined,
  calendarId: string | null | undefined
): string | null {
  if (!eventId?.trim() || isPlaceholderPrimaryCalendarId(calendarId)) return null;

  const url = new URL("https://calendar.google.com/calendar/event");
  url.searchParams.set("eid", Buffer.from(`${eventId.trim()} ${calendarId!.trim()}`).toString("base64"));
  return url.toString();
}

export function resolveGoogleCalendarEventUrl(input: {
  htmlLink?: unknown;
  eventId: string | null | undefined;
  calendarId: string | null | undefined;
  organizerEmail?: string | null | undefined;
}): string | null {
  if (isValidGoogleCalendarHtmlLink(input.htmlLink)) {
    return input.htmlLink.trim();
  }
  const effectiveCalendarId = isPlaceholderPrimaryCalendarId(input.calendarId)
    ? input.organizerEmail
    : input.calendarId;
  return buildGoogleCalendarEventUrl(input.eventId, effectiveCalendarId);
}
