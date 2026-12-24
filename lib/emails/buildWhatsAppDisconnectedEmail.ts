import { escapeHtml, escapeHtmlAttribute } from "@/lib/email/escape-html"
import { resolveWhatsAppDisconnectReason } from "@/lib/whatsapp-studio/disconnect-reason"

export interface WhatsAppDisconnectedEmailParams {
  masterName: string
  teamName: string
  reconnectUrl: string
  reason?: string | null
}

/** E-mail transacional enviado ao Master quando o WhatsApp Studio do time desconecta. */
export function buildWhatsAppDisconnectedEmail(
  params: WhatsAppDisconnectedEmailParams,
): string {
  const safeMasterName = escapeHtml(params.masterName)
  const safeTeamName = escapeHtml(params.teamName)
  const safeReconnectUrl = escapeHtmlAttribute(params.reconnectUrl)
  const translatedReason = resolveWhatsAppDisconnectReason(params.reason, "disconnected")
  const safeReason = translatedReason ? escapeHtml(translatedReason) : null

  return `
    <!DOCTYPE html>
    <html lang="pt-BR">
      <head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /></head>
      <body style="margin:0;padding:0;background:#f5f5f5;font-family:Arial,sans-serif;">
        <table role="presentation" style="width:100%;border-collapse:collapse;">
          <tr>
            <td align="center" style="padding:24px;">
              <table role="presentation" style="max-width:600px;width:100%;background:#ffffff;border-radius:12px;overflow:hidden;">
                <tr>
                  <td style="background:#ff6900;color:#ffffff;padding:24px;text-align:center;">
                    <h1 style="margin:0;font-size:22px;">Corretor Studio</h1>
                  </td>
                </tr>
                <tr>
                  <td style="padding:28px 24px;">
                    <h2 style="margin:0 0 12px 0;color:#171717;font-size:20px;">WhatsApp Studio desconectado</h2>
                    <p style="margin:0 0 16px 0;color:#525252;line-height:1.5;">
                      Olá, <strong>${safeMasterName}</strong>. O WhatsApp do time <strong>${safeTeamName}</strong> foi desconectado e o atendimento compartilhado está pausado até uma nova conexão.
                    </p>
                    ${
                      safeReason
                        ? `<p style="margin:0 0 16px 0;padding:12px 14px;background:#fff7ed;border-left:4px solid #ff6900;color:#7c2d12;font-size:13px;line-height:1.4;">Motivo informado: ${safeReason}</p>`
                        : ""
                    }
                    <p style="margin:0 0 20px 0;color:#525252;line-height:1.5;">
                      Clique no botão abaixo para acessar a tela de configurações e escanear o QR Code de reconexão.
                    </p>
                    <div style="margin-top:24px;">
                      <a href="${safeReconnectUrl}" style="display:inline-block;background:#ff6900;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;">
                        Reconectar WhatsApp
                      </a>
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </body>
    </html>
  `
}
