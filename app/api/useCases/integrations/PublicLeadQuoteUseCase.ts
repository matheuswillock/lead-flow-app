import { Output } from "@/lib/output";
import { serializeAgeEntries } from "@/lib/ageRanges";
import { pickDiagnosisPlans, ACCOMMODATION, type DiagnosisMarket } from "@/lib/planSimulator/diagnosis";
import { EMPTY_FILTERS, livesByBandFromAges } from "@/lib/planSimulator/planSimulator";
import type { QuoteState, ShareDiagnosis, SnapshotPlan } from "@/lib/planSimulator/quote";
import type {
  CatalogTableRecord,
  ProviderSearchRow,
} from "@/app/api/infra/data/repositories/planCatalog/PrismaPlanCatalogReadRepository";
import type { IPublicLeadQuoteRepository } from "@/app/api/infra/data/repositories/publicLeadQuote/PublicLeadQuoteRepository";
import { PublicLeadFormRequestSchema } from "@/app/api/v1/integrations/lead-form/DTO/requestPublicLeadForm";
import type {
  LeadFormQuoteAnswers,
  LeadFormQuoteCreateRequest,
} from "@/app/api/v1/integrations/lead-form/quote/DTO/requestLeadFormQuote";
import type { PlanQuoteUseCase } from "../planSimulator/PlanQuoteUseCase";
import type { PlanSimulatorUseCase } from "../planSimulator/PlanSimulatorUseCase";
import type { IPublicLeadFormUseCase, PublicLeadFormOriginContext } from "./IPublicLeadFormUseCase";

export const PUBLIC_LEAD_QUOTE_MESSAGES = {
  DISABLED: "A cotação não está disponível neste formulário.",
  NO_PLANS: "Não encontramos planos para esse perfil neste estado. Revise as respostas.",
  LEAD_NOT_RESOLVED: "Não foi possível anexar a cotação ao lead. Tente de novo.",
  QUOTE_NOT_SAVED: "Os dados do cliente foram salvos, mas a cotação não foi gerada. Tente de novo.",
  READY: "Cotação pronta.",
  INTERNAL: "Erro ao montar a cotação.",
} as const;

const HOSPITAL_SEARCH_LIMIT = 7;

export interface IPublicQuoteCatalog {
  listTablesByState(uf: string): Promise<CatalogTableRecord[]>;
  hospitalsByPlanoForState(uf: string): Promise<Map<number, Set<number>>>;
  searchHospitals(query: string, uf: string, limit: number): Promise<ProviderSearchRow[]>;
  findProvider(id: number): Promise<ProviderSearchRow | null>;
}

export type PublicLeadQuoteDeps = {
  catalog: IPublicQuoteCatalog;
  simulator: Pick<PlanSimulatorUseCase, "snapshotPlans">;
  quotes: Pick<PlanQuoteUseCase, "createFromPublicForm">;
  leads: Pick<IPublicLeadFormUseCase, "createPublicLead">;
  settings: { resolve(teamId: string): Promise<{ quoteEnabled: boolean } | null> };
  advisors: IPublicLeadQuoteRepository;
  /** Lista de planos do backoffice: o campo "plano atual" do lead só aceita nomes dela. */
  healthPlans: { validateAndCanonicalizePlans(names: Array<string | null>): Promise<{ missing: string[] }> };
};

export type DiagnosisPlan = SnapshotPlan & { hasRef: boolean };

export type DiagnosisView = {
  plans: DiagnosisPlan[];
  market: DiagnosisMarket | null;
  hospital: ProviderSearchRow | null;
};

const TIME_IN_PLAN_LABEL: Record<string, string> = {
  lt6m: "menos de 6 meses",
  "6m_1y": "de 6 meses a 1 ano",
  "1y_2y": "de 1 a 2 anos",
  gt2y: "mais de 2 anos",
};

/** Anotação do lead com as respostas que não têm campo próprio. */
function buildLeadNotes(answers: LeadFormQuoteAnswers): string {
  const lines = [`Cotação pelo formulário: ${answers.mode === "reduction" ? "redução de custo" : "novo plano"}`];
  if (answers.mode === "reduction") {
    if (answers.currentOperator) lines.push(`Operadora atual: ${answers.currentOperator}`);
    if (answers.currentAccommodation) {
      const label = { ward: "enfermaria", room: "apartamento", unknown: "não sabe" }[answers.currentAccommodation];
      lines.push(`Acomodação atual: ${label}`);
    }
    if (answers.currentHasCopay != null) lines.push(`Coparticipação atual: ${answers.currentHasCopay ? "sim" : "não"}`);
    if (answers.timeInPlan) lines.push(`Tempo no plano atual: ${TIME_IN_PLAN_LABEL[answers.timeInPlan]}`);
  } else if (answers.desiredAccommodation) {
    const label = { ward: "enfermaria", room: "apartamento", any: "tanto faz" }[answers.desiredAccommodation];
    lines.push(`Acomodação desejada: ${label}`);
  }
  return lines.join("\n");
}

export function agesToLeadField(ages: number[]): string {
  const counts = new Map<number, number>();
  for (const age of ages) counts.set(age, (counts.get(age) ?? 0) + 1);
  return serializeAgeEntries([...counts].map(([age, count]) => ({ age, count })));
}

function accommodationFilter(answers: LeadFormQuoteAnswers): string[] {
  if (answers.mode === "reduction") return answers.currentAccommodation === "room" ? [ACCOMMODATION.room] : [];
  if (answers.desiredAccommodation === "room") return [ACCOMMODATION.room];
  if (answers.desiredAccommodation === "ward") return [ACCOMMODATION.ward];
  return [];
}

export class PublicLeadQuoteUseCase {
  constructor(private readonly deps: PublicLeadQuoteDeps) {}

  private async isEnabled(teamId: string): Promise<boolean> {
    const settings = await this.deps.settings.resolve(teamId);
    return settings?.quoteEnabled === true;
  }

  async searchHospitals(teamId: string, uf: string, query: string): Promise<Output> {
    try {
      if (!(await this.isEnabled(teamId))) return new Output(false, [], [PUBLIC_LEAD_QUOTE_MESSAGES.DISABLED], null);
      const hospitals = await this.deps.catalog.searchHospitals(query, uf, HOSPITAL_SEARCH_LIMIT);
      return new Output(true, [], [], hospitals);
    } catch (error) {
      console.error("[PublicLeadQuoteUseCase][searchHospitals]", error);
      return new Output(false, [], [PUBLIC_LEAD_QUOTE_MESSAGES.INTERNAL], null);
    }
  }

  async simulate(teamId: string, answers: LeadFormQuoteAnswers): Promise<Output> {
    try {
      if (!(await this.isEnabled(teamId))) return new Output(false, [], [PUBLIC_LEAD_QUOTE_MESSAGES.DISABLED], null);
      const view = await this.diagnose(answers);
      return new Output(true, [], [], view satisfies DiagnosisView);
    } catch (error) {
      console.error("[PublicLeadQuoteUseCase][simulate]", error);
      return new Output(false, [], [PUBLIC_LEAD_QUOTE_MESSAGES.INTERNAL], null);
    }
  }

  /**
   * Cria (ou reaproveita, se duplicado) o lead e anexa a cotação com o diagnóstico.
   * O preço é sempre recalculado aqui: nada do navegador vira valor da cotação.
   * `leadId` volta só para a rota invalidar o cache, inclusive quando a cotação falha depois
   * do lead; a resposta pública leva apenas o token.
   */
  async createLeadWithQuote(input: LeadFormQuoteCreateRequest, originContext?: PublicLeadFormOriginContext): Promise<Output> {
    const resolved: { leadId: string | null; duplicate: boolean } = { leadId: null, duplicate: false };
    try {
      if (!(await this.isEnabled(input.teamId))) {
        return new Output(false, [], [PUBLIC_LEAD_QUOTE_MESSAGES.DISABLED], null);
      }

      const { answers, contact } = input;
      const view = await this.diagnose(answers);
      if (view.plans.length === 0) return new Output(false, [], [PUBLIC_LEAD_QUOTE_MESSAGES.NO_PLANS], null);

      const currentHealthPlan = answers.mode === "reduction" ? await this.knownHealthPlan(answers.currentOperator) : null;
      const parsedLead = PublicLeadFormRequestSchema.safeParse({
        teamId: input.teamId,
        supabaseId: input.supabaseId,
        name: contact.name,
        email: contact.email,
        phone: contact.phone,
        phoneCountry: contact.phoneCountry,
        cnpj: contact.cnpj,
        // Mesmo formato do campo de idades do CRM ("idade:quantidade").
        age: agesToLeadField(answers.ages),
        currentHealthPlan,
        currentValue: answers.mode === "reduction" && answers.currentMonthlyCents ? answers.currentMonthlyCents / 100 : null,
        referenceHospital: view.hospital?.nome ?? null,
        notes: buildLeadNotes(answers),
        assignedTo: input.assignedTo,
        customFields: input.customFields,
      });
      if (!parsedLead.success) {
        return new Output(false, [], parsedLead.error.issues.map((issue) => issue.message), null);
      }

      const leadOutput = await this.deps.leads.createPublicLead(parsedLead.data, originContext, {
        onLeadResolved: (id, info) => {
          resolved.leadId = id;
          resolved.duplicate = info.duplicate;
        },
      });
      if (!leadOutput.isValid) return leadOutput;
      const leadId = resolved.leadId;
      if (!leadId) return new Output(false, [], [PUBLIC_LEAD_QUOTE_MESSAGES.LEAD_NOT_RESOLVED], null);
      // Num lead que já existia, a cotação entra nele sem trocar o responsável, seja de quem for; o
      // feed do lead registra o envio e a cotação. Só um lead na lixeira fica de fora: a cotação
      // permanece na lista do SDR. A resposta é a mesma em todos os casos (não revela a duplicata).
      const canReceiveQuote = !resolved.duplicate || (await this.deps.advisors.isActiveTeamLead(leadId, input.teamId));
      const quoteLeadId = canReceiveQuote ? leadId : null;

      const advisor = await this.deps.advisors.findAdvisor(input.assignedTo);
      const everyPlanHasRef = view.hospital != null && view.plans.every((plan) => plan.hasRef);
      const state: QuoteState = {
        lives: livesByBandFromAges(answers.ages),
        uf: answers.uf,
        filters: {
          ...EMPTY_FILTERS,
          acomodacoes: accommodationFilter(answers),
          // Só filtra pela rede quando todos cobrem o hospital; senão o simulador abriria vazio.
          hospitalIds: everyPlanHasRef && view.hospital ? [view.hospital.id] : [],
        },
        sel: view.plans.map((plan) => plan.chave),
      };
      const diagnosis: ShareDiagnosis = {
        mode: answers.mode,
        firstName: contact.name.trim().split(/\s+/)[0] ?? "",
        ages: answers.ages,
        currentOperator: answers.mode === "reduction" ? answers.currentOperator : null,
        currentAccommodation: answers.mode === "reduction" ? answers.currentAccommodation : null,
        currentHasCopay: answers.mode === "reduction" ? answers.currentHasCopay : null,
        currentMonthly: view.market?.current ?? null,
        timeInPlan: answers.mode === "reduction" ? answers.timeInPlan : null,
        desiredAccommodation: answers.mode === "new_plan" ? answers.desiredAccommodation : null,
        hospital: view.hospital
          ? { id: view.hospital.id, nome: view.hospital.nome, bairro: view.hospital.bairro, cidade: view.hospital.cidade }
          : null,
        picks: view.plans.map((plan) => ({ chave: plan.chave, hasRef: plan.hasRef })),
        market: view.market,
        advisor,
      };

      const quoteOutput = await this.deps.quotes.createFromPublicForm(
        { teamId: input.teamId, ownerProfileId: input.assignedTo },
        { nome: contact.name.trim(), state, leadId: quoteLeadId, diagnosis },
      );
      if (!quoteOutput.isValid) {
        console.error("[PublicLeadQuoteUseCase][createLeadWithQuote] Cotação recusada após o lead", quoteOutput.errorMessages);
        return new Output(false, [], [PUBLIC_LEAD_QUOTE_MESSAGES.QUOTE_NOT_SAVED], { leadId });
      }
      const { token } = quoteOutput.result as { token: string };
      return new Output(true, [PUBLIC_LEAD_QUOTE_MESSAGES.READY], [], { token, leadId });
    } catch (error) {
      console.error("[PublicLeadQuoteUseCase][createLeadWithQuote]", error);
      if (resolved.leadId) {
        return new Output(false, [], [PUBLIC_LEAD_QUOTE_MESSAGES.QUOTE_NOT_SAVED], { leadId: resolved.leadId });
      }
      return new Output(false, [], [PUBLIC_LEAD_QUOTE_MESSAGES.INTERNAL], null);
    }
  }

  /** A operadora vira "plano atual" só se existir na lista do backoffice; senão fica só na anotação. */
  private async knownHealthPlan(operator: string | null): Promise<string | null> {
    if (!operator || operator === "Outra") return null;
    const { missing } = await this.deps.healthPlans.validateAndCanonicalizePlans([operator]);
    return missing.length === 0 ? operator : null;
  }

  private async diagnose(answers: LeadFormQuoteAnswers): Promise<DiagnosisView> {
    const [tables, network, hospital] = await Promise.all([
      this.deps.catalog.listTablesByState(answers.uf),
      this.deps.catalog.hospitalsByPlanoForState(answers.uf),
      answers.hospitalId != null ? this.deps.catalog.findProvider(answers.hospitalId) : Promise.resolve(null),
    ]);
    // Hospital de outro estado não vale como referência.
    const reference = hospital && hospital.uf === answers.uf ? hospital : null;

    const result = pickDiagnosisPlans(
      tables,
      {
        mode: answers.mode,
        uf: answers.uf,
        ages: answers.ages,
        currentOperator: answers.currentOperator,
        currentAccommodation: answers.currentAccommodation,
        currentHasCopay: answers.currentHasCopay,
        currentMonthly: answers.currentMonthlyCents != null ? answers.currentMonthlyCents / 100 : null,
        desiredAccommodation: answers.desiredAccommodation,
        hospitalId: reference?.id ?? null,
      },
      network,
    );

    const snapshots = await this.deps.simulator.snapshotPlans(
      result.picks.map((pick) => pick.table.chave),
      livesByBandFromAges(answers.ages),
    );
    const byChave = new Map(snapshots.map((plan) => [plan.chave, plan]));
    const plans: DiagnosisPlan[] = [];
    for (const pick of result.picks) {
      const snapshot = byChave.get(pick.table.chave);
      if (snapshot) plans.push({ ...snapshot, hasRef: pick.hasRef });
    }
    return { plans, market: result.market, hospital: reference };
  }
}

