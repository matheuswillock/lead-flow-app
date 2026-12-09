import type { Output } from "@/lib/output"
import type {
  BackofficeUnifiedEmailLogFilters,
  BackofficeUnifiedEmailSource,
} from "@/app/api/infra/data/repositories/backoffice/backofficeEmailDispatchLogs/IBackofficeEmailDispatchLogsRepository"

export type { BackofficeUnifiedEmailSource }

export interface BackofficeEmailDispatchLogsQuery {
  page?: number
  pageSize?: number
  filters?: BackofficeUnifiedEmailLogFilters
}

export interface IBackofficeEmailDispatchLogsUseCase {
  listByProfile(profileId: string, query: BackofficeEmailDispatchLogsQuery): Promise<Output>
  listByClientMaster(masterId: string, query: BackofficeEmailDispatchLogsQuery): Promise<Output>
  getPreview(source: BackofficeUnifiedEmailSource, id: string): Promise<Output>
}
