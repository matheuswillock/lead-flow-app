import { billingGracePaymentRepository } from "@/app/api/infra/data/repositories/billingGracePayment/BillingGracePaymentRepository"
import { memberRemovalRepository } from "@/app/api/infra/data/repositories/memberRemoval/MemberRemovalRepository"
import { RenewalRevokedUsersNotifier } from "@/app/api/services/BillingGracePayment/RenewalRevokedUsersNotifier"
import { invalidateNotificationsCache } from "@/lib/cache/invalidation"
import { createEmailService } from "@/lib/services/EmailService"

export const renewalRevokedUsersNotifier = new RenewalRevokedUsersNotifier({
  profiles: billingGracePaymentRepository,
  removal: memberRemovalRepository,
  email: createEmailService(),
  invalidate: invalidateNotificationsCache,
})
