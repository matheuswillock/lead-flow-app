import { randomUUID } from "node:crypto"
import { BackofficeLeadOrigin, BackofficeLeadStatus } from "@prisma/client"
import { Output } from "@/lib/output"
import { BackofficeLeadRepository } from "@/app/api/infra/data/repositories/backoffice/backofficeLead/BackofficeLeadRepository"
import type { IBackofficeLeadRepository } from "@/app/api/infra/data/repositories/backoffice/backofficeLead/IBackofficeLeadRepository"
import { backofficeLeadSlackNotificationService } from "@/app/api/services/backofficeLeadSlack/BackofficeLeadSlackNotificationService"
import { getEmailService } from "@/lib/services/EmailService"
import { escapeHtml } from "@/lib/email/escape-html"
import type { CreateDemoLeadInput, IBackofficeDemoLeadUseCase } from "./IBackofficeDemoLeadUseCase"

const demoRequestRecipients = [
  "matheuswillock@gmail.com",
  "nathielewillock@gmail.com",
  "bruno@onsidemarketing.com.br",
]

function buildDemoLeadNotes(input: CreateDemoLeadInput) {
  return [
    input.question
      ? "Dúvida registrada via landing page."
      : "Solicitação de demonstração via landing page.",
    input.question ? `Dúvida: ${input.question}` : null,
    input.teamSize ? `Tamanho da equipe: ${input.teamSize}` : null,
    input.preferredContactTime ? `Melhor horário para contato: ${input.preferredContactTime}` : null,
  ]
    .filter((item): item is string => Boolean(item))
    .join("\n")
}

export class BackofficeDemoLeadUseCase implements IBackofficeDemoLeadUseCase {
  constructor(private readonly leadRepository: IBackofficeLeadRepository) {}

  async create(input: CreateDemoLeadInput): Promise<Output> {
    try {
      const normalizedEmail = input.email.trim().toLowerCase()
      const sourceExternalId = input.question
        ? `question:${normalizedEmail}:${randomUUID()}`
        : `demo:${normalizedEmail}`
      const existing = await this.leadRepository.findBySourceExternalId(sourceExternalId)
      if (existing) {
        await backofficeLeadSlackNotificationService.sendLeadCreatedEventBestEffort({
          lead: existing,
          title: "Nova solicitação de demonstração (lead existente)",
          force: true,
        })

        await this.sendDemoRequestEmailBestEffort(input, existing.id, true)

        return new Output(true, ["Lead já existente para esta demonstração"], [], { id: existing.id })
      }

      const lead = await this.leadRepository.create({
        id: randomUUID(),
        name: input.name,
        email: input.email,
        phone: input.phone,
        notes: buildDemoLeadNotes(input),
        status: BackofficeLeadStatus.new_opportunity,
        origin: BackofficeLeadOrigin.landing_page,
        sourceExternalId,
        createdByProfileId: null,
      }, { actorProfileId: null, source: "public_form" })

      console.info("[BackofficeDemoLeadUseCase][create] Lead criado com sucesso", { id: lead.id })

      await backofficeLeadSlackNotificationService.sendLeadCreatedEventBestEffort({
        lead,
        title: input.question ? "Nova dúvida registrada na landing page" : "Nova solicitação de demonstração",
      })

      await this.sendDemoRequestEmailBestEffort(input, lead.id, false)

      return new Output(true, ["Lead criado com sucesso"], [], { id: lead.id })
    } catch (error) {
      console.error("[BackofficeDemoLeadUseCase][create] Erro ao criar lead", error)
      return new Output(false, [], ["Erro ao registrar lead"], null)
    }
  }

  private async sendDemoRequestEmailBestEffort(
    input: CreateDemoLeadInput,
    leadId: string,
    isDuplicate: boolean,
  ) {
    try {
      const notification = await this.sendDemoRequestEmail(input, leadId, isDuplicate)
      if (!notification.success) {
        console.error("[BackofficeDemoLeadUseCase][create] Erro ao enviar notificação de demonstração", {
          leadId,
          error: notification.error,
        })
      }
    } catch (error) {
      console.error("[BackofficeDemoLeadUseCase][create] Exceção ao enviar notificação de demonstração", {
        leadId,
        error,
      })
    }
  }

  private async sendDemoRequestEmail(input: CreateDemoLeadInput, leadId: string, isDuplicate: boolean) {
    const safeName = escapeHtml(input.name)
    const safeEmail = escapeHtml(input.email)
    const safePhone = escapeHtml(input.phone)
    const safeTeamSize = escapeHtml(input.teamSize || "Não informado")
    const safePreferredContactTime = escapeHtml(input.preferredContactTime || "Não informado")
    const safeLeadId = escapeHtml(leadId)
    const submittedAt = new Intl.DateTimeFormat("pt-BR", {
      dateStyle: "short",
      timeStyle: "short",
      timeZone: "America/Sao_Paulo",
    }).format(new Date())
    const duplicateLabel = isDuplicate ? "Lead já existente" : "Novo lead criado"

    const safeQuestion = escapeHtml(input.question || "")
    const subject = input.question
      ? `Nova dúvida na landing page: ${input.name}`
      : `Novo pedido de demonstração: ${input.name}`
    const html = `
      <!DOCTYPE html>
      <html lang="pt-BR">
        <head>
          <meta charset="UTF-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        </head>
        <body style="margin:0;padding:0;background:#f5f5f5;font-family:Segoe UI,Arial,sans-serif;">
          <table role="presentation" style="width:100%;border-collapse:collapse;">
            <tr>
              <td align="center" style="padding:24px;">
                <table role="presentation" style="max-width:640px;width:100%;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e5e7eb;">
                  <tr>
                    <td style="background:#141118;padding:22px 24px;">
                      <h1 style="margin:0;color:#ffffff;font-size:22px;line-height:1.3;">Novo pedido de demonstração</h1>
                      <p style="margin:8px 0 0;color:#d1d5db;font-size:13px;">Landing page · ${submittedAt}</p>
                    </td>
                  </tr>
                  <tr>
                    <td style="padding:24px;">
                      <table role="presentation" style="width:100%;border-collapse:collapse;">
                        <tr>
                          <td style="padding:10px 0;border-bottom:1px solid #e5e7eb;color:#6b7280;font-size:13px;">Nome</td>
                          <td style="padding:10px 0;border-bottom:1px solid #e5e7eb;color:#111827;font-size:14px;font-weight:600;text-align:right;">${safeName}</td>
                        </tr>
                        <tr>
                          <td style="padding:10px 0;border-bottom:1px solid #e5e7eb;color:#6b7280;font-size:13px;">E-mail</td>
                          <td style="padding:10px 0;border-bottom:1px solid #e5e7eb;color:#111827;font-size:14px;font-weight:600;text-align:right;">${safeEmail}</td>
                        </tr>
                        <tr>
                          <td style="padding:10px 0;border-bottom:1px solid #e5e7eb;color:#6b7280;font-size:13px;">WhatsApp</td>
                          <td style="padding:10px 0;border-bottom:1px solid #e5e7eb;color:#111827;font-size:14px;font-weight:600;text-align:right;">${safePhone}</td>
                        </tr>
                        ${
                          input.question
                            ? `<tr>
                          <td style="padding:10px 0;border-bottom:1px solid #e5e7eb;color:#6b7280;font-size:13px;">Dúvida</td>
                          <td style="padding:10px 0;border-bottom:1px solid #e5e7eb;color:#111827;font-size:14px;font-weight:600;text-align:right;white-space:pre-wrap;">${safeQuestion}</td>
                        </tr>`
                            : ""
                        }
                        <tr>
                          <td style="padding:10px 0;border-bottom:1px solid #e5e7eb;color:#6b7280;font-size:13px;">Tamanho da equipe</td>
                          <td style="padding:10px 0;border-bottom:1px solid #e5e7eb;color:#111827;font-size:14px;font-weight:600;text-align:right;">${safeTeamSize}</td>
                        </tr>
                        <tr>
                          <td style="padding:10px 0;border-bottom:1px solid #e5e7eb;color:#6b7280;font-size:13px;">Melhor horário</td>
                          <td style="padding:10px 0;border-bottom:1px solid #e5e7eb;color:#111827;font-size:14px;font-weight:600;text-align:right;">${safePreferredContactTime}</td>
                        </tr>
                        <tr>
                          <td style="padding:10px 0;border-bottom:1px solid #e5e7eb;color:#6b7280;font-size:13px;">Status</td>
                          <td style="padding:10px 0;border-bottom:1px solid #e5e7eb;color:#111827;font-size:14px;font-weight:600;text-align:right;">${duplicateLabel}</td>
                        </tr>
                        <tr>
                          <td style="padding:10px 0;color:#6b7280;font-size:13px;">Lead no backoffice</td>
                          <td style="padding:10px 0;color:#111827;font-size:14px;font-weight:600;text-align:right;">${safeLeadId}</td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
        </body>
      </html>
    `

    const text = [
      input.question ? "Nova dúvida registrada na landing page" : "Novo pedido de demonstração",
      `Data: ${submittedAt}`,
      input.question ? `Dúvida: ${input.question}` : null,
      `Nome: ${input.name}`,
      `E-mail: ${input.email}`,
      `WhatsApp: ${input.phone}`,
      `Tamanho da equipe: ${input.teamSize || "Não informado"}`,
      `Melhor horário: ${input.preferredContactTime || "Não informado"}`,
      `Status: ${duplicateLabel}`,
      `Lead no backoffice: ${leadId}`,
    ]
      .filter((line): line is string => Boolean(line))
      .join("\n")

    return getEmailService().sendEmailUntracked({
      to: demoRequestRecipients,
      subject,
      html,
      text,
    })
  }
}

export const backofficeDemoLeadUseCase = new BackofficeDemoLeadUseCase(
  new BackofficeLeadRepository()
)
