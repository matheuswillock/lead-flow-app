"use client"

import { API_CLIENT_BASE } from "@/lib/route-map"

export interface PublicStudioMeetRoomDto {
  room: {
    code: string
    title: string
    status: string
    startsAt: string
    endsAt: string
    organizerName: string
  }
  joinWindow: {
    allowed: boolean
    reason: "too_early" | "ended" | null
    opensAt: string
  }
}

export interface PublicStudioMeetTokenDto {
  token: string
  serverUrl: string
  role: "guest"
  identity: string
  room: {
    code: string
    title: string
    status: string
    startsAt: string
    endsAt: string
  }
}

export async function fetchPublicStudioMeetRoom(code: string): Promise<PublicStudioMeetRoomDto> {
  const res = await fetch(`${API_CLIENT_BASE}/public/studio-meet/${code}/join`, {
    cache: "no-store",
  })
  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.isValid) {
    throw new Error(data?.errorMessages?.join(", ") || "Sala não encontrada.")
  }
  return data.result as PublicStudioMeetRoomDto
}

export async function joinPublicStudioMeetRoom(
  code: string,
  guestName: string,
  isDesktop: boolean,
): Promise<PublicStudioMeetTokenDto> {
  const res = await fetch(`${API_CLIENT_BASE}/public/studio-meet/${code}/join`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ guestName, isDesktop }),
  })
  const data = await res.json().catch(() => null)
  if (!res.ok || !data?.isValid) {
    throw new Error(data?.errorMessages?.join(", ") || "Não foi possível entrar na sala.")
  }
  return data.result as PublicStudioMeetTokenDto
}
