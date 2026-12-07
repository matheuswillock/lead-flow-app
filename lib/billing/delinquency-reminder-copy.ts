import type { GraceNotice } from "./delinquency-tier";

export type DelinquencyReminderCopy = {
  subject: string;
  headline: string;
  bodyText: string;
  readOnlyDisclaimer: string;
};

/** O e-mail de cobrança só avisa a carência: conta em modo somente leitura não recebe mais e-mail. */
export type ReminderTier = GraceNotice;

const READ_ONLY_DISCLAIMER =
  "Seus dados continuam salvos: após o encerramento da carência, sua conta entra em modo somente leitura " +
  "nos recursos já contratados — seu histórico e leads permanecem preservados para você regularizar quando quiser.";

/**
 * Avisos da carência: o acesso ainda é completo, o e-mail lembra quantos dias faltam para
 * encerrar antes de virar somente leitura. O botão do e-mail leva à página de pagamento
 * (`/pagamento/[supabaseId]`).
 */
function graceCopy(
  notice: GraceNotice,
  options: { graceUntilLabel?: string; remainingDays?: number },
): DelinquencyReminderCopy {
  const until = options.graceUntilLabel ? `até ${options.graceUntilLabel}` : "até o fim da carência";
  if (notice === "grace_started") {
    const remainingDays = options.remainingDays;
    if (typeof remainingDays === "number" && remainingDays > 0) {
      const daysText = remainingDays === 1 ? "1 dia" : `${remainingDays} dias`;
      return {
        subject: `Corretor Studio — Em ${daysText} sua assinatura será encerrada`,
        headline: `Em ${daysText} sua assinatura será encerrada`,
        bodyText:
          `o ciclo da sua assinatura venceu e em ${daysText} (acesso completo ${until}) a assinatura será ` +
          "encerrada. Na página de pagamento você escolhe o prazo da renovação (mensal, trimestral, semestral " +
          "ou anual) e confere os usuários e times adicionais antes de pagar.",
        readOnlyDisclaimer: READ_ONLY_DISCLAIMER,
      };
    }

    return {
      subject: "Corretor Studio — O período do seu plano está se encerrando",
      headline: "O período do seu plano está se encerrando",
      bodyText:
        `o ciclo da sua assinatura venceu e sua conta está no período de carência, com acesso completo ${until}. ` +
        "Na página de pagamento você escolhe o prazo da renovação (mensal, trimestral, semestral ou anual) " +
        "e confere os usuários e times adicionais antes de pagar.",
      readOnlyDisclaimer: READ_ONLY_DISCLAIMER,
    };
  }
  return {
    subject: "Corretor Studio — Último dia de carência da sua conta",
    headline: "Último dia antes do modo somente leitura",
    bodyText:
      `hoje é o último dia do período de carência (${until}) antes do encerramento da sua assinatura. ` +
      "Renove agora para continuar usando tudo normalmente.",
    readOnlyDisclaimer: READ_ONLY_DISCLAIMER,
  };
}

export function getDelinquencyReminderCopy(
  tier: ReminderTier,
  options: { graceUntilLabel?: string; remainingDays?: number } = {},
): DelinquencyReminderCopy {
  return graceCopy(tier, options);
}
