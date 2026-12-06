import { createSupabaseAdmin } from "@/lib/supabase/server"
import { getEmailService } from "@/lib/services/EmailService"
import { getFullUrl } from "@/lib/utils/app-url"
import { buildSetPasswordEmailAuthLink } from "@/lib/supabase/email-auth-link"
import { billingGracePaymentRepository } from "@/app/api/infra/data/repositories/billingGracePayment/BillingGracePaymentRepository"

/**
 * Envia o convite por e-mail para os novos usuários adicionados na renovação após a confirmação
 * do pagamento. Executado em melhor esforço: falha de envio não reverte o pagamento liquidado.
 */
export async function sendRenewalAddedUserInvites(paymentId: string): Promise<void> {
  try {
    const pending = await billingGracePaymentRepository.findPendingRenewalInvites(paymentId)
    if (pending.users.length === 0) return

    const supabaseAdmin = createSupabaseAdmin()
    if (!supabaseAdmin) return

    const emailService = getEmailService()
    const redirectTo = getFullUrl("/set-password")

    for (const user of pending.users) {
      try {
        const { data, error } = await supabaseAdmin.auth.admin.generateLink({
          type: "invite",
          email: user.email,
          options: {
            redirectTo,
            data: { name: user.name, invited: true, first_access: true },
          },
        })
        if (error || !data?.properties?.action_link) {
          throw new Error("Erro ao gerar link de convite")
        }
        const supabaseUserId = (data as { user?: { id?: string } })?.user?.id
        if (supabaseUserId) {
          await billingGracePaymentRepository.linkProfileSupabaseId(user.profileId, supabaseUserId)
        }
        await emailService.sendOperatorInviteEmail({
          operatorName: user.name,
          operatorEmail: user.email,
          operatorRole: user.role,
          managerName: pending.managerName,
          inviteUrl: buildSetPasswordEmailAuthLink(data, "invite"),
        })
      } catch (inviteError) {
        console.warn("[sendRenewalAddedUserInvites] Erro ao enviar convite:", inviteError)
      }
    }
  } catch (error) {
    console.warn("[sendRenewalAddedUserInvites] Erro ao consultar convites pendentes:", error)
  }
}
