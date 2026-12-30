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
  }): Promise<BackofficeStudioMeetConfigDto>
  fetchMonitoring(): Promise<BackofficeStudioMeetMonitoringDto>
}
