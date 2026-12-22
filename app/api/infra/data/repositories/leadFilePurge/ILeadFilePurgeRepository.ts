export type LeadFilePurgeItem = {
  id: string
  leadId: string
  bucket: string
  path: string
  attempts: number
}

/** Fila persistente de arquivos a apagar do Storage depois da purga de um lead. */
export interface ILeadFilePurgeRepository {
  /** Arrenda os itens vencidos (SKIP LOCKED): outra execução concorrente não pega os mesmos. */
  claimDue(input: { now: Date; leaseUntil: Date; limit: number; leadId?: string }): Promise<LeadFilePurgeItem[]>
  markRemoved(ids: string[]): Promise<void>
  /** Registra a falha, soma uma tentativa e reagenda. O item continua na fila. */
  markFailed(input: { id: string; error: string; nextAttemptAt: Date }): Promise<void>
}
