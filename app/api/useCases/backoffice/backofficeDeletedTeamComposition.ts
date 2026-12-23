import { BackofficeDeletedTeamRepository } from "@/app/api/infra/data/repositories/backoffice/deletedTeam/BackofficeDeletedTeamRepository"
import { memberProBillingUseCase } from "@/app/api/useCases/billing/MemberProBillingUseCase"
import { BackofficeDeletedTeamUseCase } from "./BackofficeDeletedTeamUseCase"

export const backofficeDeletedTeamUseCase = new BackofficeDeletedTeamUseCase(
  new BackofficeDeletedTeamRepository(),
  memberProBillingUseCase,
)
