import { createHash, randomBytes } from "node:crypto";

export type PublicRsvpResponse = "yes" | "maybe" | "no";
export type GoogleCalendarRsvpStatus = "accepted" | "tentative" | "declined";

export function isPublicRsvpResponse(value: string | null): value is PublicRsvpResponse {
  return value === "yes" || value === "maybe" || value === "no";
}

export function generatePublicRsvpToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashPublicRsvpToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function toGoogleCalendarResponseStatus(
  response: string,
): GoogleCalendarRsvpStatus | null {
  switch (response) {
    case "yes":
      return "accepted";
    case "maybe":
      return "tentative";
    case "no":
      return "declined";
    default:
      return null;
  }
}
