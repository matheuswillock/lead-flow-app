import { studioMeetRepository } from "@/app/api/infra/data/repositories/studioMeet/StudioMeetRepository"
import { notificationService } from "@/app/api/services/notifications/NotificationService"
import { LiveKitRoomService } from "@/app/api/services/studioMeet/LiveKitRoomService"
import { SupabaseCronStudioMeetScheduler } from "@/app/api/services/studioMeet/SupabaseCronStudioMeetScheduler"
import { BackofficeStudioMeetUseCase } from "./BackofficeStudioMeetUseCase"
import { ExtendStudioMeetRoomUseCase } from "./ExtendStudioMeetRoomUseCase"
import { IssueStudioMeetTokenUseCase } from "./IssueStudioMeetTokenUseCase"
import { ModerateStudioMeetUseCase } from "./ModerateStudioMeetUseCase"
import { ProcessLiveKitWebhookUseCase } from "./ProcessLiveKitWebhookUseCase"
import { StudioMeetRoomsUseCase } from "./StudioMeetRoomsUseCase"

const liveKitService = new LiveKitRoomService(() => studioMeetRepository.getBackofficeConfig())
const studioMeetScheduler = new SupabaseCronStudioMeetScheduler()

export const studioMeetRoomsUseCase = new StudioMeetRoomsUseCase(
  studioMeetRepository,
  liveKitService,
  studioMeetScheduler,
)

export const issueStudioMeetTokenUseCase = new IssueStudioMeetTokenUseCase(
  studioMeetRepository,
  liveKitService,
)

export const moderateStudioMeetUseCase = new ModerateStudioMeetUseCase(
  studioMeetRepository,
  liveKitService,
)

export const extendStudioMeetRoomUseCase = new ExtendStudioMeetRoomUseCase(
  studioMeetRepository,
  studioMeetScheduler,
)

export const processLiveKitWebhookUseCase = new ProcessLiveKitWebhookUseCase(
  studioMeetRepository,
  liveKitService,
  notificationService,
)

export const backofficeStudioMeetUseCase = new BackofficeStudioMeetUseCase(studioMeetRepository)
