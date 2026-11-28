import type {
  BackofficeEventNotifierConfigDto,
  BackofficeEventNotifierDeliveryDto,
  BackofficeEventNotifierOverviewDto,
  TestBackofficeEventNotifierPayload,
  TestBackofficeEventNotifierResultDto,
  UpdateBackofficeEventNotifierPayload,
} from "../context/BackofficeEventNotifierTypes"

export interface IBackofficeEventNotifierService {
  getOverview(): Promise<BackofficeEventNotifierOverviewDto>
  updateConfig(
    payload: UpdateBackofficeEventNotifierPayload
  ): Promise<BackofficeEventNotifierConfigDto>
  sendTest(
    payload: TestBackofficeEventNotifierPayload
  ): Promise<TestBackofficeEventNotifierResultDto>
  retryDelivery(deliveryId: string): Promise<BackofficeEventNotifierDeliveryDto>
}
