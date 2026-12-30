"use client"

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react"
import { useParams } from "next/navigation"
import { useTeamContext } from "@/app/context/TeamContext"
import { useUserContext } from "@/app/context/UserContext"
import { toast } from "@/components/smoothui/toast"
import { toastUserError } from "@/lib/ui/to-user-toast-message"
import {
  closeStudioMeetRoom,
  createStudioMeetRoom,
  issueStudioMeetMemberToken,
  listStudioMeetRooms,
  type StudioMeetRoomDto,
  type StudioMeetSessionDto,
} from "../services/StudioMeetWorkspaceService"

interface StudioMeetWorkspaceContextValue {
  teamId: string | null
  supabaseId: string
  rooms: StudioMeetRoomDto[]
  activeSession: StudioMeetSessionDto | null
  isLoading: boolean
  isCreating: boolean
  errorMessage: string | null
  reload: () => Promise<void>
  createRoom: (input: { title: string; startsAt: string; durationMinutes?: number }) => Promise<boolean>
  joinRoom: (code: string) => Promise<void>
  endRoom: (code: string) => Promise<void>
  leaveSession: () => void
}

const StudioMeetWorkspaceContext = createContext<StudioMeetWorkspaceContextValue | null>(null)

export function StudioMeetWorkspaceProvider({ children }: { children: ReactNode }) {
  const params = useParams()
  const supabaseId = String(params?.supabaseId ?? "")
  const { activeTeamId } = useTeamContext()
  const { user } = useUserContext()

  const [rooms, setRooms] = useState<StudioMeetRoomDto[]>([])
  const [activeSession, setActiveSession] = useState<StudioMeetSessionDto | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isCreating, setIsCreating] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const reload = useCallback(async () => {
    if (!activeTeamId || !supabaseId) return
    setIsLoading(true)
    setErrorMessage(null)
    try {
      const list = await listStudioMeetRooms(activeTeamId, supabaseId)
      setRooms(list)
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Erro ao carregar salas.")
    } finally {
      setIsLoading(false)
    }
  }, [activeTeamId, supabaseId])

  useEffect(() => {
    void reload()
  }, [reload])

  const createRoom = useCallback(
    async (input: { title: string; startsAt: string; durationMinutes?: number }) => {
      if (!activeTeamId || !supabaseId) return false
      setIsCreating(true)
      try {
        await createStudioMeetRoom(activeTeamId, supabaseId, input)
        toast.success("Sala Studio Meet criada.")
        await reload()
        return true
      } catch (error) {
        toastUserError(error)
        return false
      } finally {
        setIsCreating(false)
      }
    },
    [activeTeamId, reload, supabaseId],
  )

  const joinRoom = useCallback(
    async (code: string) => {
      if (!activeTeamId || !supabaseId) return
      try {
        const isDesktop = !window.matchMedia("(max-width: 767px)").matches
        const session = await issueStudioMeetMemberToken(activeTeamId, supabaseId, code, {
          displayName: user?.fullName || user?.email || "Corretor",
          isDesktop,
        })
        setActiveSession(session)
      } catch (error) {
        toastUserError(error)
      }
    },
    [activeTeamId, supabaseId, user?.email, user?.fullName],
  )

  const endRoom = useCallback(
    async (code: string) => {
      if (!activeTeamId || !supabaseId) return
      try {
        await closeStudioMeetRoom(activeTeamId, supabaseId, code)
        toast.success("Sala encerrada.")
        if (activeSession?.room.code === code) {
          setActiveSession(null)
        }
        await reload()
      } catch (error) {
        toastUserError(error)
      }
    },
    [activeSession?.room.code, activeTeamId, reload, supabaseId],
  )

  const leaveSession = useCallback(() => {
    setActiveSession(null)
    void reload()
  }, [reload])

  return (
    <StudioMeetWorkspaceContext.Provider
      value={{
        teamId: activeTeamId ?? null,
        supabaseId,
        rooms,
        activeSession,
        isLoading,
        isCreating,
        errorMessage,
        reload,
        createRoom,
        joinRoom,
        endRoom,
        leaveSession,
      }}
    >
      {children}
    </StudioMeetWorkspaceContext.Provider>
  )
}

export function useStudioMeetWorkspace() {
  const ctx = useContext(StudioMeetWorkspaceContext)
  if (!ctx) {
    throw new Error("useStudioMeetWorkspace deve ser usado dentro de StudioMeetWorkspaceProvider.")
  }
  return ctx
}
