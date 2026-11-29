import type { DelinquencyTier, GraceNotice } from "./delinquency-tier";

export type DelinquencyReminderCopy = {
  subject: string;
  headline: string;
  bodyText: string;
};

type AccessTier = Exclude<DelinquencyTier, "full_access">;

/** Tudo o que o e-mail de cobrança pode avisar: os dois degraus de acesso e os dois avisos da carência. */
export type ReminderTier = AccessTier | GraceNotice;

/**
 * Texto de cada degrau, alinhado à Fase A: dias 1 a 5 carência, e após a carência
 * modo somente leitura nos recursos já contratados (sem corte total para `past_due`;
 * pausa total só ocorre em assinatura suspensa/cancelada). O botão do e-mail leva à
 * página de pagamento (`/pagamento/[supabaseId]`).
 */
const COPY_BY_TIER: Record<AccessTier, DelinquencyReminderCopy> = {
  crm_only: {
    subject: "Corretor Studio — Sua conta está em modo somente leitura",
    headline: "Sua conta está em modo somente leitura",
    bodyText:
      "sua assinatura está em atraso e sua conta entrou no modo somente leitura nos recursos já contratados. " +
      "Regularize o pagamento para voltar a criar e editar normalmente.",
  },
  cut_off: {
    subject: "Corretor Studio — Lembrete de regularização da sua assinatura",
    headline: "Sua conta segue em modo somente leitura",
    bodyText:
      "sua assinatura está em atraso há mais de 15 dias e sua conta segue em modo somente leitura nos recursos já contratados " +
      "(ou pausada caso a assinatura esteja suspensa ou cancelada). Regularize o pagamento para recuperar o acesso completo.",
  },
};

/** Avisos da carência: o acesso ainda é completo, o e-mail pede a renovação antes de perdê-lo. */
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
  if (tier === "grace_started" || tier === "grace_last_day") return graceCopy(tier, options.graceUntilLabel);
  return COPY_BY_TIER[tier];
}
