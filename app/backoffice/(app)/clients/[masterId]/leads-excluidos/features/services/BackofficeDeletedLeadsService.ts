import { backofficeDeletedLeadsService } from "@/app/backoffice/features/deleted-leads/services/BackofficeDeletedLeadsService"
import type { IBackofficeDeletedLeadsService } from "./IBackofficeDeletedLeadsService"

/** Serviço desta página. A consulta vem do escopo do cliente (masterId), feita pelo serviço compartilhado. */
export const clientDeletedLeadsService: IBackofficeDeletedLeadsService = backofficeDeletedLeadsService
