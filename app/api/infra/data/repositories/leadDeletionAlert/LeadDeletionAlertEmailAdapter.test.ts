import { describe, expect, it } from "bun:test"
import { LeadDeletionAlertEmailAdapter, type AlertEmailSender } from "./LeadDeletionAlertEmailAdapter"

const OPTIONS = {
  to: "gestora@example.test",
  subject: "Série de exclusões de leads no time Alfa",
  html: "<p>ok</p>",
  attachments: [{ filename: "leads-excluidos.xlsx", content: Buffer.from("x") }],
  idempotencyKey: "lead-deletion-alert:burst-1:delivery-1",
}

function senderReturning(result: unknown) {
  const calls: Parameters<AlertEmailSender["sendEmailUntracked"]>[0][] = []
  const sender: AlertEmailSender = {
    async sendEmailUntracked(options) {
      calls.push(options)
      return result
    },
  }
  return { sender, calls }
}

describe("LeadDeletionAlertEmailAdapter", () => {
  it("envia para um destinatário em lista, com anexo e idempotencyKey", async () => {
    const { sender, calls } = senderReturning({ success: true, data: { data: { id: "re_1" }, error: null } })

    await new LeadDeletionAlertEmailAdapter(sender).sendEmail(OPTIONS)

    expect(calls).toHaveLength(1)
    expect(calls[0].to).toEqual([OPTIONS.to])
    expect(calls[0].attachments).toEqual(OPTIONS.attachments)
    expect(calls[0].idempotencyKey).toBe(OPTIONS.idempotencyKey)
  })

  it("devolve o id do provedor quando o envio tem sucesso", async () => {
    const { sender } = senderReturning({ success: true, data: { data: { id: "re_1" }, error: null } })

    const outcome = await new LeadDeletionAlertEmailAdapter(sender).sendEmail(OPTIONS)

    expect(outcome).toEqual({ success: true, messageId: "re_1" })
  })

  it("repassa a recusa do EmailService como falha, sem lançar", async () => {
    const { sender } = senderReturning({ success: false, error: "cota excedida" })

    const outcome = await new LeadDeletionAlertEmailAdapter(sender).sendEmail(OPTIONS)

    expect(outcome).toEqual({ success: false, error: "cota excedida" })
  })

  it("converte exceção do envio em falha, sem lançar", async () => {
    const sender: AlertEmailSender = {
      async sendEmailUntracked() {
        throw new Error("rede caiu")
      },
    }

    const outcome = await new LeadDeletionAlertEmailAdapter(sender).sendEmail(OPTIONS)

    expect(outcome.success).toBe(false)
    expect(outcome.error).toBeString()
  })
})
