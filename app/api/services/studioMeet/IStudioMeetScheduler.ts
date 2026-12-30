export interface IStudioMeetScheduler {
  scheduleCloseRoom(roomId: string, endsAt: Date): Promise<void>
  unscheduleCloseRoom(roomId: string): Promise<void>
}
