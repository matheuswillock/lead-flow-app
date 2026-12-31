import { requestOutput } from "@/lib/http/request-output"
import { API_CLIENT_BASE } from "@/lib/route-map"
import type { DirectorySession } from "./ITeamDirectoryService"

export function send<T>(session: DirectorySession, path: string, init: RequestInit = {}) {
  return requestOutput<T>(`${API_CLIENT_BASE}${path}`, {
    cache: "no-store",
    ...init,
    headers: { ...init.headers, "x-supabase-user-id": session.supabaseId, "x-team-id": session.teamId },
  })
}
