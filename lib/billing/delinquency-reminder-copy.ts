import type { GraceNotice } from "./delinquency-tier";

export type DelinquencyReminderCopy = {
  subject: string;
  headline: string;
  bodyText: string;
};

/** O e-mail de cobrança só avisa a carência: conta em modo somente leitura não recebe mais e-mail. */
export type ReminderTier = GraceNotice;

/**
 * Avisos da carência: o acesso ainda é completo, o e-mail pede a renovação antes de perdê-lo. O
 * botão do e-mail leva à página de pagamento (`/pagamento/[supabaseId]`).
 */
function graceCopy(notice: GraceNotice, graceUntilLabel: string | undefined): DelinquencyReminderCopy {
  const until = graceUntilLabel ? `até ${graceUntilLabel}` : "até o fim da carência";
  if (notice === "grace_started") {
    return {
      subject: "Corretor Studio — O período do seu plano está se encerrando",
      headline: "O período do seu plano está se encerrando",
      bodyText:
        `o ciclo da sua assinatura venceu e sua conta está no período de carência, com acesso completo ${until}. ` +
        "Na página de pagamento você escolhe o prazo da renovação (mensal, trimestral, semestral ou anual) " +
        "e confere os usuários e times adicionais antes de pagar.",
    };
  }
  return {
    subject: "Corretor Studio — Último dia de carência da sua conta",
    headline: "Último dia antes do modo somente leitura",
    bodyText:
      `hoje é o último dia do período de carência (${until}). Depois dele, sua conta passa para o modo ` +
      "somente leitura nos recursos já contratados. Renove agora para continuar usando tudo.",
  };
}

export function getDelinquencyReminderCopy(
  tier: ReminderTier,
  options: { graceUntilLabel?: string } = {},
): DelinquencyReminderCopy {
  return graceCopy(tier, options.graceUntilLabel);
}
