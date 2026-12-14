export interface IBackofficeAdhesionLedgerCutoverRepository {
  /** Adesões com cobrança emitida ainda em aberto (parcela do ledger ou cobrança principal antiga). */
  listWithLiveCharges(): Promise<string[]>
}
