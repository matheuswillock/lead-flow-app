import {
  LEAD_DELETION_BURST_LIMIT,
  LEAD_DELETION_WINDOW_MS,
  LEAD_RETENTION_DAYS,
} from "./lead-deletion-policy";

const SAO_PAULO_TIME_ZONE = "America/Sao_Paulo";
const MINUTE_MS = 60_000;

const pausedTimeFormatter = new Intl.DateTimeFormat("pt-BR", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: SAO_PAULO_TIME_ZONE,
});

/** Texto que aparece no diálogo "Excluir lead", aprovado no briefing de Leads excluídos. */
export function leadDeleteDialogDescription(leadName: string): string {
  return (
    `${leadName} sai do funil. Por ${LEAD_RETENTION_DAYS} dias, o gestor do time ou o suporte do Corretor Studio ` +
    "pode recuperar este lead. Depois disso, ele é apagado definitivamente."
  );
}

/** Aviso de pausa: o horário de liberação sai sempre em America/Sao_Paulo. */
export function leadDeletionPausedMessage(pausedUntil: Date | string): string {
  const until = pausedTimeFormatter.format(new Date(pausedUntil));
  const windowMinutes = LEAD_DELETION_WINDOW_MS / MINUTE_MS;
  return `Exclusões pausadas até ${until}. O time excluiu ${LEAD_DELETION_BURST_LIMIT} leads em ${windowMinutes} minutos.`;
}

/** Notificação LEAD_DELETION_BURST: rótulo do selo e do link para a tela de leads excluídos. */
export const LEAD_DELETION_BURST_BADGE_LABEL = "Leads excluídos";
export const LEAD_DELETION_BURST_LINK_LABEL = "Ver leads excluídos";

/** Conta do dono (master): os leads do time seguem para a lixeira. Não há botão de restauração no app. */
export const OWNER_ACCOUNT_DELETION_LEADS_NOTICE =
  `Os leads do seu time ficam guardados por ${LEAD_RETENTION_DAYS} dias e depois são apagados definitivamente. ` +
  "Recuperá-los nesse prazo depende do suporte do Corretor Studio.";

/** Exclusão de time: os leads vão para a lixeira; quem recupera é o suporte. */
export const TEAM_DELETION_LEADS_NOTICE =
  `Os leads do time vão para a lixeira por ${LEAD_RETENTION_DAYS} dias e depois são apagados definitivamente. ` +
  "O suporte do Corretor Studio pode recuperá-los nesse prazo.";

/**
 * Itens "deletar permanentemente" do diálogo de exclusão de conta. Só o master apaga operadores e
 * managers vinculados; o histórico de atividades segue junto com os leads (ver a cascata de time).
 */
export function accountDeletionImpactItems(isMaster: boolean): string[] {
  const ownItem = "Sua conta e todos os dados pessoais";
  return isMaster
    ? [ownItem, "Todos os operadores vinculados à sua conta", "Todos os managers relacionados"]
    : [ownItem];
}

/** Operador ou manager excluindo a própria conta: os leads não são apagados. */
export const MEMBER_ACCOUNT_DELETION_LEADS_NOTICE = "Seus leads continuam no time, sem responsável.";

/** Remover um usuário do time: os leads dele não são apagados. */
export const MEMBER_REMOVAL_LEADS_NOTICE = "Os leads dele continuam no time, sem responsável.";

/**
 * Exclusão de cliente no backoffice: times e leads ficam guardados. O backoffice não restaura a conta
 * (restoreTeam devolve master_deleted), então a recuperação depende da equipe técnica.
 */
export const BACKOFFICE_CLIENT_DELETION_LEADS_NOTICE =
  `Os times e os leads do cliente ficam guardados por ${LEAD_RETENTION_DAYS} dias e depois são apagados definitivamente. ` +
  "O backoffice não restaura a conta: nesse prazo, recuperar os dados depende da equipe técnica.";

/**
 * Exclusão de membro que é master de outra conta: times e leads dessa conta ficam guardados, com a
 * mesma regra de recuperação pela equipe técnica.
 */
export const BACKOFFICE_MASTER_MEMBER_DELETION_LEADS_NOTICE =
  `Os times e os leads da conta dele ficam guardados por ${LEAD_RETENTION_DAYS} dias e depois são apagados definitivamente. ` +
  "O backoffice não restaura a conta: nesse prazo, recuperar os dados depende da equipe técnica.";
