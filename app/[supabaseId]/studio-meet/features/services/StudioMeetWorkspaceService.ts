"use client"

import { API_CLIENT_BASE } from "@/lib/route-map"

export interface StudioMeetRoomDto {
  id: string
  teamId: string
  leadId: string | null
  organizerProfileId: string
  code: string
  title: string
  status: "scheduled" | "live" | "ended" | "cancelled"
  startsAt: string
  endsAt: string
  durationMinutes: number
  extendedMinutes: number
  maxParticipants: number
  recordingStatus?: "recording" | "uploaded" | "expired" | "failed" | null
  recordingExpiresAt?: string | null
  totalRecordingChunks?: number | null
  transcriptionStatus?: "pending" | "processing" | "completed" | "failed" | null
  lead: { id: string; name: string } | null
  organizer: { id: string; fullName: string | null; email: string }
}

export interface StudioMeetRecordingConfigDto {
  chunkDurationMinutes: number
  retentionDays: number
  qualityPreset: "480p" | "720p"
}

export interface StudioMeetSessionDto {
  token: string
  serverUrl: string
  role: "organizer" | "co_organizer"
  identity: string
  room: StudioMeetRoomDto
  recordingConfig?: StudioMeetRecordingConfigDto
}

export interface StudioMeetRecordingChunkDto {
  id: string
  position: number
  durationSeconds: number | null
  videoSizeBytes: number | null
  transcriptionStatus: "pending" | "processing" | "completed" | "failed"
  transcription: string | null
  videoUrl: string | null
}

export interface StudioMeetRoomRecordingsDto {
  roomId: string
  roomCode: string
  roomTitle: string
  recordingStatus: "recording" | "uploaded" | "expired" | "failed" | null
  recordingExpiresAt: string | null
  retentionDays: number
  totalRecordingChunks: number | null
  transcriptionStatus: "pending" | "processing" | "completed" | "failed" | null
  transcriptionError: string | null
  transcription: string | null
  transcribedAt: string | null
  chunks: StudioMeetRecordingChunkDto[]
}

export async function listStudioMeetRooms(
  teamId: string,
  supabaseId: string,
): Promise<StudioMeetRoomDto[]> {
  const res = await fetch(`${API_CLIENT_BASE}/teams/${teamId}/studio-meet/rooms`, {
    headers: {
      "x-supabase-user-id": supabaseId,
      "x-team-id": teamId,
    },
    cache: "no-store",
  })
  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.isValid) {
    throw new Error(data?.errorMessages?.join(", ") || "Erro ao listar salas Studio Meet.")
  }
  return (data.result?.rooms ?? []) as StudioMeetRoomDto[]
}

export async function createStudioMeetRoom(
  teamId: string,
  supabaseId: string,
  input: { title: string; startsAt: string; durationMinutes?: number },
): Promise<{ room: StudioMeetRoomDto; path: string }> {
  const res = await fetch(`${API_CLIENT_BASE}/teams/${teamId}/studio-meet/rooms`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-supabase-user-id": supabaseId,
      "x-team-id": teamId,
    },
    body: JSON.stringify(input),
  })
  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.isValid) {
    throw new Error(data?.errorMessages?.join(", ") || "Erro ao criar sala Studio Meet.")
  }
  return data.result as { room: StudioMeetRoomDto; path: string }
}

export async function issueStudioMeetMemberToken(
  teamId: string,
  supabaseId: string,
  code: string,
  input: { displayName?: string; isDesktop: boolean },
): Promise<StudioMeetSessionDto> {
  const res = await fetch(`${API_CLIENT_BASE}/teams/${teamId}/studio-meet/rooms/${code}/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-supabase-user-id": supabaseId,
      "x-team-id": teamId,
    },
    body: JSON.stringify(input),
  })
  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.isValid) {
    throw new Error(data?.errorMessages?.join(", ") || "Não foi possível entrar na sala.")
  }
  return data.result as StudioMeetSessionDto
}

export async function closeStudioMeetRoom(
  teamId: string,
  supabaseId: string,
  code: string,
): Promise<void> {
  const res = await fetch(`${API_CLIENT_BASE}/teams/${teamId}/studio-meet/rooms/${code}/close`, {
    method: "POST",
    headers: {
      "x-supabase-user-id": supabaseId,
      "x-team-id": teamId,
    },
  })
  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.isValid) {
    throw new Error(data?.errorMessages?.join(", ") || "Erro ao encerrar sala.")
  }
}

export async function fetchStudioMeetRoomRecordings(
  teamId: string,
  supabaseId: string,
  code: string,
): Promise<StudioMeetRoomRecordingsDto> {
  const res = await fetch(
    `${API_CLIENT_BASE}/teams/${teamId}/studio-meet/rooms/${code}/recordings`,
    {
      headers: {
        "x-supabase-user-id": supabaseId,
        "x-team-id": teamId,
      },
      cache: "no-store",
    },
  )
  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.isValid) {
    throw new Error(data?.errorMessages?.join(", ") || "Erro ao carregar gravações.")
  }
  return data.result as StudioMeetRoomRecordingsDto
}

export async function retryStudioMeetTranscription(
  teamId: string,
  supabaseId: string,
  code: string,
): Promise<void> {
  const res = await fetch(
    `${API_CLIENT_BASE}/teams/${teamId}/studio-meet/rooms/${code}/recordings/retry`,
    {
      method: "POST",
      headers: {
        "x-supabase-user-id": supabaseId,
        "x-team-id": teamId,
      },
    },
  )
  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.isValid) {
    throw new Error(data?.errorMessages?.join(", ") || "Erro ao reprocessar transcrição.")
  }
}
