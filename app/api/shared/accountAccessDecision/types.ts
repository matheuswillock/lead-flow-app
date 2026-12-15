export type AccountAccessRestrictionReason =
  | "banned"
  | "past_due"
  | "suspended"
  | "canceled"
  | "subscription_unavailable"

export type AccountAccessDecision =
  | {
      state: "allowed"
      /** Present only when access is granted by a temporary operational grace. */
      temporaryAccessGranted?: true
      temporaryAccessUntil?: string | null
      /**
       * Presente só na carência de cobrança: a assinatura venceu (past_due) e o acesso segue até
       * esta data (ISO). Concessões operacionais não preenchem este campo.
       */
      billingGraceUntil?: string
    }
  | {
      state: "read_only"
      reason: AccountAccessRestrictionReason
      temporaryAccessUntil?: string | null
      isBillingOwner?: boolean
    }
  | {
      state: "restricted"
      reason: AccountAccessRestrictionReason
      isBillingOwner?: boolean
    }

export type AccountAccessRecord = {
  billingOwnerId: string
  subscriptionStatus: string | null
  subscriptionNextDueDate?: Date | null
  hasPermanentSubscription: boolean
  memberProActive?: boolean
  memberProBlocked?: boolean
  /** Expiração do Member PRO perdido: a carência de 5 dias conta a partir dela. */
  memberProAccessExpiresAt?: Date | null
  annualSubscriptionActive?: boolean
  temporaryAccessGranted?: boolean
  temporaryAccessUntil?: Date | null
  temporaryAccessReason?: string | null
  isBanned: boolean
  /**
   * Manager do backoffice numa conta de cliente (suporte): não está sujeito ao
   * bloqueio de cobrança da conta nem tem assinatura própria para avaliar.
   */
  isSupportAccess?: boolean
}

export interface IAccountAccessDecisionRepository {
  resolveAccount(input: {
    profileId: string
    teamId?: string | null
  }): Promise<AccountAccessRecord | null>
  resolveProfileId(supabaseId: string): Promise<string | null>
  resolveTeamMasterProfileId?(teamId: string): Promise<string | null>
}
