import type {
  MonthlyPixOfferListResult,
  MonthlyPixOfferMasterItem,
} from "../context/BackofficeMonthlyPixOfferTypes"

export interface IBackofficeMonthlyPixOfferService {
  list(): Promise<MonthlyPixOfferListResult>
  setEnabled(profileId: string, enabled: boolean): Promise<MonthlyPixOfferMasterItem>
}
