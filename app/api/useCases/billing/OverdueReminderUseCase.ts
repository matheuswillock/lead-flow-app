import { Output } from "@/lib/output";
import { createEmailService } from "@/lib/services/EmailService";
import { getAppUrl } from "@/lib/utils/app-url";
import {
  billingEngineRepository,
  type PastDueSubscriptionForDunningRow,
} from "@/app/api/infra/data/repositories/billing/BillingEngineRepository";
import type { EmailService } from "@/lib/services/EmailService";
import {
  DELINQUENCY_CRM_ONLY_AFTER_DAYS,
  resolveEffectiveNextDueDate,
  resolveGraceNotice,
  resolveGraceRemainingDays,
  type GraceNotice,
} from "@/lib/billing/delinquency-tier";
import { resolveBillingGraceUntil } from "@/app/api/shared/billing/billingGraceWindow";
import {
  GRACE_ROLLOUT_UNTIL,
  applyGraceRolloutStart,
  isGraceRolloutActive,
} from "@/lib/billing/grace-rollout";

/** Marca de dedupe de cada aviso da carência: um por dia restante no ciclo de atraso. */
function resolveGraceNoticeChangeType(notice: GraceNotice, remainingDays: number): string {
  if (notice === "grace_last_day" || remainingDays <= 0) {
    return "delinquency_grace_last_day";
  }
  return `delinquency_grace_days_remaining_${remainingDays}`;
}
const GRACE_DATE_FORMAT = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "America/Sao_Paulo",
});
const DELINQUENCY_REMINDER_SOURCE = "OverdueReminderUseCase";

/** Linhas lidas por página do banco. */
const DUNNING_PAGE_SIZE = 200;
/** Teto de e-mails (enviados + falhos) por execução do cron. */
const DUNNING_EMAIL_BUDGET = 200;

type DunningRunContext = {
  emailService: EmailService;
  appUrl: string;
};

type DunningRunTotals = {
  candidates: number;
  sent: number;
  failed: number;
  deduped: number;
  skipped: number;
  noticeLogFailed: number;
};

/**
 * Avisos por e-mail da carência (vencimento até o dia anterior ao modo somente leitura): o do
 * início e o do último dia, para o master renovar enquanto ainda tem acesso completo. Decisão de
 * 2026-11-30: a conta que já entrou em modo somente leitura não recebe mais e-mail; o aviso dela é
 * o banner dentro do app. O destinatário é o `profile.email` do master dono da assinatura.
 *
 * O atraso é medido pela data de vencimento efetiva (`resolveEffectiveNextDueDate`) e cada aviso é
 * deduplicado pela timeline append-only (`SubscriptionChangeLog`): um por aviso por ciclo.
 */
export class OverdueReminderUseCase {
  async processOverdueReminders(): Promise<Output> {
    const context: DunningRunContext = {
      emailService: createEmailService(),
      appUrl: getAppUrl({ removeTrailingSlash: true }),
    };
    const totals: DunningRunTotals = {
      candidates: 0,
      sent: 0,
      failed: 0,
      deduped: 0,
      skipped: 0,
      noticeLogFailed: 0,
    };

    await this.processGraceNotices(context, totals);

    console.info("[OverdueReminderUseCase] done", totals);

    // Quando o envio deu certo mas a marca de dedupe não gravou, o run PRECISA sair inválido:
    // senão `withCronAudit` registra sucesso e nunca aciona o callback de falha (Slack), e a
    // idempotência do Resend (24h) deixa o mesmo e-mail sair de novo amanhã sem ninguém saber.
    const hasUnrecordedNotices = totals.noticeLogFailed > 0;

    return new Output(
      !hasUnrecordedNotices,
      ["Cron overdue-reminder executado"],
      hasUnrecordedNotices
        ? [
            `${totals.noticeLogFailed} marca(s) de dedupe não gravada(s) após envio — ` +
              "e-mail pode ser reenviado nas próximas execuções (idempotência do Resend expira em 24h)",
          ]
        : [],
      totals,
    );
  }

  /**
   * Aviso da carência de uma conta só, no mesmo envio e com a mesma marca de dedupe do cron: quem
   * acabou de entrar na carência (repasse da recorrência antiga) é avisado na hora, e a execução
   * diária não repete o aviso do mesmo dia.
   */
  async notifyGraceForProfile(profileId: string): Promise<"sent" | "deduped" | "skipped" | "failed"> {
    const row = await billingEngineRepository.findPastDueSubscriptionForDunning(profileId);
    if (!row) return "skipped";
    const totals: DunningRunTotals = { candidates: 1, sent: 0, failed: 0, deduped: 0, skipped: 0, noticeLogFailed: 0 };
    await this.processGraceRow(
      row,
      { emailService: createEmailService(), appUrl: getAppUrl({ removeTrailingSlash: true }) },
      totals,
    );
    if (totals.failed > 0 || totals.noticeLogFailed > 0) return "failed";
    if (totals.sent > 0) return "sent";
    return totals.deduped > 0 ? "deduped" : "skipped";
  }

  private async processGraceNotices(context: DunningRunContext, totals: DunningRunTotals): Promise<void> {
    const now = new Date();
    // Durante a virada de 30/11 todo `past_due` está em carência (até o fim do dia 05/12), mesmo o
    // vencido há meses; sem lote por vencimento. Fora dela vale o corte normal de hoje − 5 dias.
    const graceStart =
      isGraceRolloutActive(now) && now.getTime() < GRACE_ROLLOUT_UNTIL.getTime()
        ? new Date(0)
        : new Date(now.getTime() - DELINQUENCY_CRM_ONLY_AFTER_DAYS * 24 * 60 * 60 * 1000);
    let afterProfileId: string | undefined;

    while (totals.sent + totals.failed < DUNNING_EMAIL_BUDGET) {
      const page = await billingEngineRepository.findPastDueSubscriptionsInGrace({
        take: DUNNING_PAGE_SIZE,
        graceStart,
        afterProfileId,
      });

      for (const row of page) {
        if (totals.sent + totals.failed >= DUNNING_EMAIL_BUDGET) return;
        totals.candidates += 1;
        await this.processGraceRow(row, context, totals);
        afterProfileId = row.profileId;
      }
      if (page.length < DUNNING_PAGE_SIZE) return;
    }
  }

  private async processGraceRow(
    row: PastDueSubscriptionForDunningRow,
    context: DunningRunContext,
    totals: DunningRunTotals,
  ): Promise<void> {
    const email = row.profile.email;
    const effectiveDueDate = resolveEffectiveNextDueDate(
      row.subscriptionNextDueDate,
      row.profile.subscriptionNextDueDate,
    );
    const remainingDays = effectiveDueDate
      ? resolveGraceRemainingDays({ subscriptionStatus: "past_due", subscriptionNextDueDate: effectiveDueDate })
      : null;
    const notice = effectiveDueDate
      ? resolveGraceNotice({ subscriptionStatus: "past_due", subscriptionNextDueDate: effectiveDueDate })
      : null;
    if (!email || !effectiveDueDate || !notice || remainingDays === null) {
      totals.skipped += 1;
      return;
    }

    const graceUntil = resolveBillingGraceUntil({
      subscriptionStatus: "past_due",
      subscriptionNextDueDate: effectiveDueDate,
    });
    await this.notify(
      {
        row,
        email,
        effectiveDueDate,
        notice,
        remainingDays,
        // O último dia de acesso é o dia do último instante da carência (o fim é 00:00 do dia seguinte).
        graceUntilLabel: graceUntil ? GRACE_DATE_FORMAT.format(new Date(graceUntil.getTime() - 1)) : undefined,
      },
      context,
      totals,
    );
  }

  /** Dedupe, envio e marca de dedupe de um aviso da carência. */
  private async notify(
    input: {
      row: PastDueSubscriptionForDunningRow;
      email: string;
      effectiveDueDate: Date;
      notice: GraceNotice;
      remainingDays: number;
      graceUntilLabel?: string;
    },
    context: DunningRunContext,
    totals: DunningRunTotals,
  ): Promise<void> {
    const { row, email, notice, remainingDays } = input;
    // Avisos gravados antes da virada não contam: a data limite mudou, então o master
    // recebe o aviso de novo, uma vez por dia restante, com o prazo novo.
    const effectiveDueDate = applyGraceRolloutStart(input.effectiveDueDate, new Date());
    const changeType = resolveGraceNoticeChangeType(notice, remainingDays);

    try {
      // Aviso não é transição de status: sem eventType, para não contar como "overdue" nas métricas.
      const alreadyNotified = await billingEngineRepository.hasDelinquencyNoticeSince({
        profileId: row.profileId,
        eventType: null,
        changeType,
        since: effectiveDueDate,
      });
      if (alreadyNotified) {
        totals.deduped += 1;
        return;
      }

      const manageUrl = row.profile.supabaseId
        ? `${context.appUrl}/pagamento/${row.profile.supabaseId}`
        : `${context.appUrl}/sign-in`;

      const res = await context.emailService.sendDelinquencyReminderEmail({
        userName: row.profile.fullName || email.split("@")[0],
        userEmail: email,
        tier: notice,
        manageUrl,
        graceUntilLabel: input.graceUntilLabel,
        remainingDays,
        idempotencyKey: `delinquency:${row.profileId}:${notice}:${remainingDays}:${effectiveDueDate.toISOString()}`,
      });

      if (!res.success) {
        totals.failed += 1;
        console.error("[OverdueReminderUseCase] falha e-mail", {
          profileId: row.profileId,
          notice,
          error: res.error,
        });
        return;
      }

      totals.sent += 1;

      // A marca de dedupe é gravada por um caminho que PROPAGA erro — se ela falhasse em silêncio,
      // o e-mail sairia de novo todo dia depois das 24h de idempotência do provedor.
      try {
        await billingEngineRepository.recordDelinquencyNotice({
          profileId: row.profileId,
          eventType: null,
          changeType,
          source: DELINQUENCY_REMINDER_SOURCE,
          metadata: { tier: notice, remainingDays, subscriptionNextDueDate: effectiveDueDate.toISOString() },
        });
      } catch (error) {
        totals.noticeLogFailed += 1;
        console.error("[OverdueReminderUseCase] e-mail enviado SEM marca de dedupe", {
          profileId: row.profileId,
          notice,
          error,
        });
      }
    } catch (error) {
      totals.failed += 1;
      console.error("[OverdueReminderUseCase] erro", {
        profileId: row.profileId,
        notice,
        error,
      });
    }
  }
}

export const overdueReminderUseCase = new OverdueReminderUseCase();
