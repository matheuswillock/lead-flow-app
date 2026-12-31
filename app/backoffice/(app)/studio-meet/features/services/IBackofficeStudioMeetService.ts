import type {
  BackofficeStudioMeetConfigDto,
  BackofficeStudioMeetMonitoringDto,
} from "./BackofficeStudioMeetService"

export interface IBackofficeStudioMeetService {
  fetchConfig(): Promise<BackofficeStudioMeetConfigDto>
  saveConfig(input: {
    livekitUrl: string
    apiKey: string
    apiSecret?: string
    recordingChunkDurationMinutes: number
    recordingRetentionDays: number
    recordingQualityPreset: "480p" | "720p"
  }): Promise<BackofficeStudioMeetConfigDto>
  fetchMonitoring(): Promise<BackofficeStudioMeetMonitoringDto>
}
