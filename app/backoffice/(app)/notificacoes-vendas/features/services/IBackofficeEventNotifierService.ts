import type {
  BackofficeEventNotifierConfigDto,
  BackofficeEventNotifierDeliveryDto,
  BackofficeEventNotifierOverviewDto,
  CreateBackofficeEventNotifierPayload,
  TestBackofficeEventNotifierPayload,
  TestBackofficeEventNotifierResultDto,
  UpdateBackofficeEventNotifierPayload,
} from "../context/BackofficeEventNotifierTypes"

export interface IBackofficeEventNotifierService {
  getOverview(): Promise<BackofficeEventNotifierOverviewDto>
  createConfig(
    payload: CreateBackofficeEventNotifierPayload
  ): Promise<BackofficeEventNotifierConfigDto>
  updateConfig(
    payload: UpdateBackofficeEventNotifierPayload
  ): Promise<BackofficeEventNotifierConfigDto>
  deleteConfig(id: string): Promise<{ id: string }>
  sendTest(
    payload: TestBackofficeEventNotifierPayload
  ): Promise<TestBackofficeEventNotifierResultDto>
  retryDelivery(deliveryId: string): Promise<BackofficeEventNotifierDeliveryDto>
}
