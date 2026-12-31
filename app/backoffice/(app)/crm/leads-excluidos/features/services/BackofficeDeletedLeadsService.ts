import { backofficeDeletedLeadsService } from "@/app/backoffice/features/deleted-leads/services/BackofficeDeletedLeadsService"
import type { IBackofficeDeletedLeadsService } from "./IBackofficeDeletedLeadsService"

/** Serviço desta página. A consulta vem do escopo do CRM (kind=backoffice), feita pelo serviço compartilhado. */
export const crmDeletedLeadsService: IBackofficeDeletedLeadsService = backofficeDeletedLeadsService
