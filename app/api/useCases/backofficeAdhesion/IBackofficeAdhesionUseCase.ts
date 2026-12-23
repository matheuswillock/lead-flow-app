import type { BackofficeAdhesionStatus } from "@prisma/client"
import type { Output } from "@/lib/output"
import type {
  BackofficeAdhesionCardCheckoutInput,
  BackofficeAdhesionCreateInput,
  BackofficeAdhesionPaymentWebhookInput,
  BackofficeAdhesionPixCheckoutRequest,
  BackofficeAdhesionUpdateInput,
} from "@/app/api/services/backofficeAdhesion/IBackofficeAdhesionService"
import type { AsaasAccountId } from "@/lib/asaas"
import type { LeadAuditContext } from "@/lib/leads/lead-audit-context"

export interface IBackofficeAdhesionUseCase {
  list(input: {
    page: number
    pageSize: number
    status?: BackofficeAdhesionStatus
    query?: string
  }): Promise<Output>
  getOptions(): Promise<Output>
  create(
    input: BackofficeAdhesionCreateInput,
    createdByBackofficeUserId: string | null,
    audit: LeadAuditContext
  ): Promise<Output>
  update(id: string, input: BackofficeAdhesionUpdateInput, audit: LeadAuditContext): Promise<Output>
  deletePending(id: string, audit: LeadAuditContext): Promise<Output>
  resend(id: string): Promise<Output>
  resendInvite(id: string, audit: LeadAuditContext): Promise<Output>
  getPendingInvoiceUrls(id: string): Promise<Output>
  getPublicUrl(id: string): Promise<Output>
  getPublicDetails(token: string): Promise<Output>
  createPixCheckout(
    token: string,
    input: BackofficeAdhesionPixCheckoutRequest,
    idempotencyKey: string
  ): Promise<Output>
  createCardCheckout(token: string, input: BackofficeAdhesionCardCheckoutInput, idempotencyKey: string): Promise<Output>
  getPaymentStatus(token: string, options?: { sync?: boolean }): Promise<Output>
  processPaymentWebhook(
    event: string,
    payment: BackofficeAdhesionPaymentWebhookInput,
    account: AsaasAccountId,
    options?: { deferEmailDelivery?: boolean }
  ): Promise<Output>
}
