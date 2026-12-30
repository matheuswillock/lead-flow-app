import type { MasterPlatformUserBillingRecord } from "@/app/api/infra/data/repositories/backoffice/PlatformUsersRepository/IBackofficePlatformUsersRepository"
import type { InvoiceRecord } from "./clientInvoice"

export type InvoiceSourceContext = {
  readonly master: MasterPlatformUserBillingRecord
  readonly timezone: string
  readonly now: Date
}

export type InvoiceSourceResult = {
  readonly records: readonly InvoiceRecord[]
  /** `true` quando só parte da origem respondeu (por exemplo, uma de duas contas). */
  readonly partial?: boolean
}

/** De onde vêm faturas de um cliente. Origem nova = uma implementação registrada na composição. */
export interface InvoiceSource {
  readonly key: string
  list(context: InvoiceSourceContext): Promise<InvoiceSourceResult>
  /** Busca direta por id, para origens em que listar tudo é caro ou omite registros. */
  find?(context: InvoiceSourceContext, invoiceId: string): Promise<InvoiceRecord | null>
}
