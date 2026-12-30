import type { IStudioMeetScheduler } from "./IStudioMeetScheduler"

/**
 * Agendador baseado no job global `studio-meet-close-expired` do Supabase pg_cron,
 * que consulta salas expiradas a cada minuto via `/api/cron/studio-meet/close-expired`.
 */
export class SupabaseCronStudioMeetScheduler implements IStudioMeetScheduler {
  async scheduleCloseRoom(roomId: string, endsAt: Date): Promise<void> {
    if (!roomId || Number.isNaN(endsAt.getTime())) {
      return
    }
  }

  async unscheduleCloseRoom(_roomId: string): Promise<void> {
    return
  }
}
