import { Output } from "@/lib/output"
import { createEmailService } from "@/lib/services/EmailService"
import { getAppUrl } from "@/lib/utils/app-url"
import {
  backofficeRenewalLinkRepository,
  type IBackofficeRenewalLinkRepository,
} from "@/app/api/infra/data/repositories/backoffice/RenewalLinkRepository/BackofficeRenewalLinkRepository"

export interface IBackofficeRenewalEmailSender {
  sendRenewalLinkEmail(data: {
    userName: string
    userEmail: string
    renewalUrl: string
  }): Promise<{ success: boolean; error?: string }>
}

export interface BackofficeRenewalLinkInput {
  masterId: string
  deliver: "email" | "link"
}

export class BackofficeRenewalLinkUseCase {
  constructor(
    private readonly repository: IBackofficeRenewalLinkRepository = backofficeRenewalLinkRepository,
    private readonly emailSender: IBackofficeRenewalEmailSender = createEmailService(),
    private readonly resolveAppUrl: () => string = () => getAppUrl({ removeTrailingSlash: true }),
  ) {}

  async execute(input: BackofficeRenewalLinkInput): Promise<Output> {
    try {
      const master = await this.repository.findMasterById(input.masterId)
      if (!master || !master.isMaster) {
        return new Output(false, [], ["Usuário master não encontrado"], null)
      }
      if (master.hasPermanentSubscription) {
        return new Output(false, [], ["Assinatura vitalícia não possui link de renovação"], null)
      }
      if (!master.supabaseId) {
        return new Output(
          false,
          [],
          ["Usuário master sem vínculo de autenticação para gerar link de renovação"],
          null,
        )
      }

      const renewalUrl = `${this.resolveAppUrl()}/pagamento/${master.supabaseId}`

      if (input.deliver === "link") {
        return new Output(true, ["Link de renovação gerado"], [], {
          renewalUrl,
          email: master.email,
        })
      }

      const userName = master.fullName?.trim() || master.email.split("@")[0] || "Cliente"
      const sent = await this.emailSender.sendRenewalLinkEmail({
        userName,
        userEmail: master.email,
        renewalUrl,
      })
      if (!sent.success) {
        return new Output(false, [], [sent.error ?? "Não foi possível enviar o e-mail de renovação"], null)
      }

      return new Output(true, ["Link de renovação enviado por e-mail"], [], {
        renewalUrl,
        email: master.email,
      })
    } catch (error) {
      console.error("[BackofficeRenewalLinkUseCase][execute]", error)
      return new Output(false, [], ["Erro ao processar link de renovação"], null)
    }
  }
}

export const backofficeRenewalLinkUseCase = new BackofficeRenewalLinkUseCase()
