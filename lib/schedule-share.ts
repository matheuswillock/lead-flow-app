import { createHash, createHmac } from "node:crypto";

const SCHEDULE_SHARE_TTL_MS = 24 * 60 * 60 * 1000;
const MEETING_JOIN_EARLY_WINDOW_MS = 15 * 60 * 1000;
const PUBLIC_MEETING_TTL_MS = 8 * 60 * 60 * 1000;
const PUBLIC_MEETING_EARLY_WINDOW_MS = 5 * 60 * 1000;

function getScheduleShareSecret(): string {
  const secret = process.env.ENCRYPTION_KEY;
  if (!secret) {
    throw new Error("ENCRYPTION_KEY não configurada para compartilhamento de agendamento.");
  }
  return secret;
}

function buildScheduleShareSignature(scheduleId: string, expiresAtIso: string): string {
  return createHmac("sha256", getScheduleShareSecret())
    .update(`${scheduleId}:${expiresAtIso}`)
    .digest("hex");
}

export function generateScheduleShareToken(scheduleId: string, expiresAt: Date): string {
  const expiresAtIso = expiresAt.toISOString();
  return Buffer.from(`${scheduleId}.${expiresAtIso}.${buildScheduleShareSignature(scheduleId, expiresAtIso)}`, "utf8")
    .toString("base64url");
}

export function generateOpaqueScheduleShareToken(scheduleId: string): string {
  return createHmac("sha256", getScheduleShareSecret())
    .update(`schedule-share:${scheduleId}`)
    .digest("base64url");
}

export function hashScheduleShareToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function parseScheduleShareToken(token: string): {
  scheduleId: string;
  expiresAt: Date;
} {
  const decoded = Buffer.from(token, "base64url").toString("utf8");
  const firstDot = decoded.indexOf(".");
  const lastDot = decoded.lastIndexOf(".");
  if (firstDot === -1 || firstDot === lastDot) {
    throw new Error("Token de agendamento inválido.");
  }

  const scheduleId = decoded.slice(0, firstDot);
  const expiresAtIso = decoded.slice(firstDot + 1, lastDot);
  const signature = decoded.slice(lastDot + 1);
  const expiresAt = new Date(expiresAtIso);
  if (!scheduleId || !expiresAtIso || !signature || Number.isNaN(expiresAt.getTime()) ||
      signature !== buildScheduleShareSignature(scheduleId, expiresAtIso)) {
    throw new Error("Token de agendamento inválido.");
  }
  return { scheduleId, expiresAt };
}

export function getScheduleShareExpiry(meetingDate: Date): Date {
  return new Date(meetingDate.getTime() + SCHEDULE_SHARE_TTL_MS);
}

export function getScheduleJoinAvailableAt(meetingDate: Date): Date {
  return new Date(meetingDate.getTime() - MEETING_JOIN_EARLY_WINDOW_MS);
}

export function getPublicMeetingExpiry(meetingDate: Date): Date {
  return new Date(meetingDate.getTime() + PUBLIC_MEETING_TTL_MS);
}

export function getPublicMeetingJoinAvailableAt(meetingDate: Date): Date {
  return new Date(meetingDate.getTime() - PUBLIC_MEETING_EARLY_WINDOW_MS);
}

export function isOpaqueScheduleShareToken(token: string): boolean {
  return /^[A-Za-z0-9_-]{43}$/.test(token);
}

export function isScheduleShareExpired(expiresAt?: Date | null, now: Date = new Date()): boolean {
  if (!expiresAt) return true;
  return expiresAt.getTime() <= now.getTime();
}
