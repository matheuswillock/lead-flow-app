import type { Output } from "@/lib/output"

export interface BackofficeExternalPaymentInput {
  reference: string
  proofUrl?: string | null
  paidAt?: string | null
}

export interface BackofficeAuditActor {
  profileId: string
  backofficeUserId: string | null
  backofficeEmail: string
}

export interface IBackofficePlatformUsersUseCase {
  listMasterUsers(
    filters: { name?: string; email?: string; team?: string; plan?: "lifetime" | "monthly" | "trial" | "none"; userType?: "common" | "member_pro" } | undefined,
    pagination: { page: number; pageSize: number }
  ): Promise<Output>

  getMasterUserDetails(
    masterProfileId: string,
    options: { query?: string; page: number; pageSize: number }
  ): Promise<Output>

  listMasterUserTeams(masterProfileId: string): Promise<Output>

  getMasterUserInvoices(
    masterProfileId: string,
    options: {
      page: number
      pageSize: number
      status?: string
      period?: string
      timezone?: string
    }
  ): Promise<Output>

  listMasterUserPendingActions(masterProfileId: string): Promise<Output>

  cancelMasterUserPendingAction(
    masterProfileId: string,
    pendingActionId: string,
    actor: {
      profileId: string
      backofficeUserId: string | null
      backofficeEmail: string
    }
  ): Promise<Output>

  getMasterUserInvoiceById(
    masterProfileId: string,
    invoiceId: string
  ): Promise<Output>

  updateMasterUserInvoice(
    masterProfileId: string,
    invoiceId: string,
    data: { value: number; dueDate: string }
  ): Promise<Output>

  deleteMasterUserInvoice(
    masterProfileId: string,
    invoiceId: string,
    actor: {
      profileId: string
      backofficeUserId: string | null
      backofficeEmail: string
    }
  ): Promise<Output>

  notifyMasterUserInvoiceStatusEmail(
    masterProfileId: string,
    invoiceId: string
  ): Promise<Output>

  markMasterUserInvoicePaidExternally(
    masterProfileId: string,
    invoiceId: string,
    input: BackofficeExternalPaymentInput,
    actor: BackofficeAuditActor
  ): Promise<Output>

  updateMasterUser(
    masterProfileId: string,
    data: {
      fullName?: string
      phone?: string | null
      cpfCnpj?: string | null
      postalCode?: string | null
      address?: string | null
      addressNumber?: string | null
      neighborhood?: string | null
      complement?: string | null
      city?: string | null
      state?: string | null
      functions?: string[]
      hasPermanentSubscription?: boolean
      hasUnlimitedUsers?: boolean
      hasMonthlyPixOffer?: boolean
      multiskillEnabled?: boolean
    }
  ): Promise<Output>

  deleteMasterUser(masterProfileId: string, actorProfileId: string): Promise<Output>

  addMemberToMasterUser(
    masterProfileId: string,
    data: {
      fullName: string
      email: string
      phone?: string | null
      role: "manager" | "backoffice" | "operator"
      functions: ("SDR" | "CLOSER")[]
      teamId: string
      canCreateAccountUsers?: boolean
      canManageAccountTeams?: boolean
      canTransferAccountLeads?: boolean
      generateCharge?: boolean
    },
    actor?: BackofficeAuditActor
  ): Promise<Output>

  addMasterUserToTeam(
    masterProfileId: string,
    teamId: string,
    actor?: BackofficeAuditActor
  ): Promise<Output>

  addTeamToMasterUser(
    masterProfileId: string,
    data: { name: string; generateCharge?: boolean },
    actor?: BackofficeAuditActor
  ): Promise<Output>

  updateTeamForMasterUser(
    masterProfileId: string,
    teamId: string,
    data: { name?: string; transferTargetTeamIds?: string[]; updatedBy?: string }
  ): Promise<Output>

  deleteTeamFromMasterUser(
    masterProfileId: string,
    teamId: string,
    actorProfileId: string
  ): Promise<Output>
}
