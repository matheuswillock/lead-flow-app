import { describe, expect, test } from "bun:test";
import {
  generatePublicRsvpToken,
  hashPublicRsvpToken,
  isPublicRsvpResponse,
  toGoogleCalendarResponseStatus,
} from "./schedule-share-rsvp";

describe("public RSVP tokens", () => {
  test("generates independent opaque tokens and stores only a deterministic hash", () => {
    const first = generatePublicRsvpToken();
    const second = generatePublicRsvpToken();

    expect(first).not.toBe(second);
    expect(first).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(hashPublicRsvpToken("hello")).toBe("2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824");
    expect(hashPublicRsvpToken(first)).not.toBe(first);
  });

  test("maps the public choices to Google Calendar attendee statuses", () => {
    expect(toGoogleCalendarResponseStatus("yes")).toBe("accepted");
    expect(toGoogleCalendarResponseStatus("maybe")).toBe("tentative");
    expect(toGoogleCalendarResponseStatus("no")).toBe("declined");
    expect(toGoogleCalendarResponseStatus("other")).toBeNull();
  });

  test("recognizes only supported RSVP values", () => {
    expect(isPublicRsvpResponse("yes")).toBe(true);
    expect(isPublicRsvpResponse("maybe")).toBe(true);
    expect(isPublicRsvpResponse("no")).toBe(true);
    expect(isPublicRsvpResponse("accepted")).toBe(false);
    expect(isPublicRsvpResponse(null)).toBe(false);
  });
});
