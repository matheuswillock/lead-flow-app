import { healthPlanService } from "@/app/api/services/healthPlans/HealthPlanService";
import { PrismaPlanCatalogReadRepository } from "@/app/api/infra/data/repositories/planCatalog/PrismaPlanCatalogReadRepository";
import { publicLeadQuoteRepository } from "@/app/api/infra/data/repositories/publicLeadQuote/PublicLeadQuoteRepository";
import { PlanQuoteUseCase } from "../planSimulator/PlanQuoteUseCase";
import { PlanSimulatorUseCase } from "../planSimulator/PlanSimulatorUseCase";
import { teamLeadFormSettingsUseCase } from "../teamLeadFormSettings/TeamLeadFormSettingsUseCase";
import { publicLeadFormUseCase } from "./PublicLeadFormUseCase";
import { PublicLeadQuoteUseCase } from "./PublicLeadQuoteUseCase";

/** Fiação de produção: o caso de uso recebe tudo por interface, os testes injetam dublês. */
export const publicLeadQuoteUseCase = new PublicLeadQuoteUseCase({
  catalog: new PrismaPlanCatalogReadRepository(),
  simulator: new PlanSimulatorUseCase(),
  quotes: new PlanQuoteUseCase(),
  leads: publicLeadFormUseCase,
  settings: teamLeadFormSettingsUseCase,
  advisors: publicLeadQuoteRepository,
  healthPlans: healthPlanService,
});
