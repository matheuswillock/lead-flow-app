import type { DirectoryPendingPayment } from "@/app/api/infra/data/repositories/teamDirectory/ITeamDirectoryRepository"
import type { DirectoryScope } from "@/app/api/services/teamDirectory/TeamDirectoryScopeService"

/** O master cancela qualquer pendência; o manager, só a que ele mesmo pediu. */
export function canCancelPayment(payment: DirectoryPendingPayment, scope: DirectoryScope): boolean {
  return scope.isMaster || payment.requestedByProfileId === scope.profileId
}

export function isPaymentVisible(payment: DirectoryPendingPayment, scope: DirectoryScope): boolean {
  if (canCancelPayment(payment, scope)) return true
  return payment.teamId !== null && scope.userAdminTeamIds.has(payment.teamId)
}
