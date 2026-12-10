export type MonthlyPixOfferMasterTeam = {
  id: string
  name: string
}

export type MonthlyPixOfferMasterRecord = {
  profileId: string
  fullName: string
  email: string
  hasMonthlyPixOffer: boolean
  teams: MonthlyPixOfferMasterTeam[]
}

export interface IBackofficeMonthlyPixOfferRepository {
  listMasters(): Promise<MonthlyPixOfferMasterRecord[]>
  setMonthlyPixOffer(profileId: string, enabled: boolean): Promise<MonthlyPixOfferMasterRecord | null>
}
