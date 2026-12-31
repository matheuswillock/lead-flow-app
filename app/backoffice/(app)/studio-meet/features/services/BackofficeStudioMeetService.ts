"use client"

import { API_CLIENT_BASE } from "@/lib/route-map"

export interface BackofficeStudioMeetConfigDto {
  livekitUrl: string
  apiKey: string
  hasApiSecret: boolean
  apiSecretPreview: string | null
  recordingChunkDurationMinutes: number
  recordingRetentionDays: number
  recordingQualityPreset: "480p" | "720p"
  updatedAt: string | null
}

export interface StudioMeetMonitoringRoomDto {
  id: string
  code: string
  title: string
  status: string
  startsAt: string
  endsAt: string
  durationMinutes: number
  extendedMinutes: number
  organizer: { id: string; fullName: string | null; email: string }
}

export interface StudioMeetQualitySampleDto {
  id: string
  roomId: string
  roomTitle: string
  participantIdentity: string
  resolutionHeight: number | null
  fps: number | null
  bitrateKbps: number | null
  packetLossPercent: number | null
  rttMs: number | null
  qualityLimitationReason: string | null
  createdAt: string
}

export interface BackofficeStudioMeetMonitoringDto {
  liveRooms: StudioMeetMonitoringRoomDto[]
  scheduledRooms: StudioMeetMonitoringRoomDto[]
  recentEndedRooms: StudioMeetMonitoringRoomDto[]
  totalMinutesLast30Days: number
  averagePacketLossPercent: number | null
  averageRttMs: number | null
  recentQualitySamples: StudioMeetQualitySampleDto[]
}

export async function fetchBackofficeStudioMeetConfig(): Promise<BackofficeStudioMeetConfigDto> {
  const res = await fetch(`${API_CLIENT_BASE}/backoffice/studio-meet/config`, {
    cache: "no-store",
  })
  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.isValid) {
    throw new Error(data?.errorMessages?.join(", ") || "Erro ao carregar configuração do Studio Meet.")
  }
  return data.result as BackofficeStudioMeetConfigDto
}

export async function saveBackofficeStudioMeetConfig(input: {
  livekitUrl: string
  apiKey: string
  apiSecret?: string
  recordingChunkDurationMinutes: number
  recordingRetentionDays: number
  recordingQualityPreset: "480p" | "720p"
}): Promise<BackofficeStudioMeetConfigDto> {
  const res = await fetch(`${API_CLIENT_BASE}/backoffice/studio-meet/config`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  })
  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.isValid) {
    throw new Error(data?.errorMessages?.join(", ") || "Erro ao salvar configuração do Studio Meet.")
  }
  return data.result as BackofficeStudioMeetConfigDto
}

export async function fetchBackofficeStudioMeetMonitoring(): Promise<BackofficeStudioMeetMonitoringDto> {
  const res = await fetch(`${API_CLIENT_BASE}/backoffice/studio-meet/monitoring`, {
    cache: "no-store",
  })
  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.isValid) {
    throw new Error(data?.errorMessages?.join(", ") || "Erro ao carregar monitoramento do Studio Meet.")
  }
  return data.result.summary as BackofficeStudioMeetMonitoringDto
}
