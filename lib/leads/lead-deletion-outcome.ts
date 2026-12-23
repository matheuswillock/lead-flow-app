import { leadDeletionPausedMessage } from "./lead-deletion-copy";

export const LEAD_DELETED_REFRESH_WARNING =
  "O lead foi excluído, mas a lista não foi atualizada. Atualize a página para ver as mudanças.";

/**
 * Depois de um DELETE confirmado, a atualização da lista não pode transformar a exclusão em falha.
 * Devolve o aviso para a tela mostrar e entrega o erro a quem registra o log.
 */
export async function refreshAfterLeadDeleted(
  refresh: () => Promise<void> | void,
  onError: (error: unknown) => void,
): Promise<string | null> {
  try {
    await refresh();
    return null;
  } catch (error) {
    onError(error);
    return LEAD_DELETED_REFRESH_WARNING;
  }
}

export type LeadDeleteOutcome =
  /** Exclusão feita. `pauseNotice` existe quando esta exclusão abriu a pausa da série. */
  | { kind: "deleted"; pauseNotice: string | null }
  /** Trava ativa (HTTP 429): o lead continua no funil. */
  | { kind: "paused"; message: string }
  | { kind: "error"; message: string };

type ApiOutputBody = {
  isValid?: boolean;
  errorMessages?: string[];
  result?: unknown;
};

type DeletedResult = { series?: { pausedUntil?: string } | null };
type PausedResult = { status?: string; pausedUntil?: string };

/**
 * Traduz a resposta de DELETE /api/v1/leads/{id} em um desfecho que a tela entende.
 * Pura: não lê rede nem toast. Erro sem mensagem utilizável cai na mensagem de reserva.
 */
export function toLeadDeleteOutcome(status: number, body: unknown, fallbackMessage: string): LeadDeleteOutcome {
  const output = (body ?? null) as ApiOutputBody | null;
  const firstError = output?.errorMessages?.[0];

  if (status === 429) {
    const pausedUntil = (output?.result as PausedResult | null | undefined)?.pausedUntil;
    if (pausedUntil) return { kind: "paused", message: leadDeletionPausedMessage(pausedUntil) };
    return { kind: "error", message: firstError ?? fallbackMessage };
  }

  if (status >= 200 && status < 300 && output?.isValid) {
    const seriesPausedUntil = (output.result as DeletedResult | null | undefined)?.series?.pausedUntil;
    return {
      kind: "deleted",
      pauseNotice: seriesPausedUntil ? leadDeletionPausedMessage(seriesPausedUntil) : null,
    };
  }

  return { kind: "error", message: firstError ?? fallbackMessage };
}
