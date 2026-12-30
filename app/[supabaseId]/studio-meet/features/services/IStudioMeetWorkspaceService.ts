import type { StudioMeetRoomDto, StudioMeetSessionDto } from "./StudioMeetWorkspaceService"

export interface IStudioMeetWorkspaceService {
  listRooms(teamId: string, supabaseId: string): Promise<StudioMeetRoomDto[]>
  createRoom(
    teamId: string,
    supabaseId: string,
    input: { title: string; startsAt: string; durationMinutes?: number },
  ): Promise<{ room: StudioMeetRoomDto; path: string }>
  issueMemberToken(
    teamId: string,
    supabaseId: string,
    code: string,
    input: { displayName?: string; isDesktop: boolean },
  ): Promise<StudioMeetSessionDto>
  closeRoom(teamId: string, supabaseId: string, code: string): Promise<void>
}
