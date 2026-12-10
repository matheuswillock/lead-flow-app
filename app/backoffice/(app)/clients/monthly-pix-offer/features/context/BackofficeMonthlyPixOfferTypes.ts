export type MonthlyPixOfferMasterTeam = {
  id: string
  name: string
}

export type MonthlyPixOfferMasterItem = {
  profileId: string
  fullName: string
  email: string
  hasMonthlyPixOffer: boolean
  teams: MonthlyPixOfferMasterTeam[]
}

export type MonthlyPixOfferListResult = {
  masters: MonthlyPixOfferMasterItem[]
}

export interface IBackofficeMonthlyPixOfferState {
  masters: MonthlyPixOfferMasterItem[]
  isLoading: boolean
  error: string | null
  updatingProfileId: string | null
}

export interface IBackofficeMonthlyPixOfferActions {
  fetchMasters: () => Promise<void>
  toggleMaster: (profileId: string, enabled: boolean) => Promise<boolean>
}

export type IBackofficeMonthlyPixOfferContext = IBackofficeMonthlyPixOfferState &
  IBackofficeMonthlyPixOfferActions
