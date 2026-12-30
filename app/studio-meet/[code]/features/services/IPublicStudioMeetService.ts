import type { PublicStudioMeetRoomDto, PublicStudioMeetTokenDto } from "./PublicStudioMeetService"

export interface IPublicStudioMeetService {
  fetchRoom(code: string): Promise<PublicStudioMeetRoomDto>
  joinRoom(code: string, guestName: string, isDesktop: boolean): Promise<PublicStudioMeetTokenDto>
}
