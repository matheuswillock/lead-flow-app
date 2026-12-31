import type { DiagnosisReportPlan } from "@/components/plan-simulator/diagnosis/diagnosisReportModel";
import type { ShareDiagnosis } from "@/lib/planSimulator/quote";
import type { QuoteHospital, toApiAnswers } from "../context/quoteSteps";

export type QuoteApiAnswers = ReturnType<typeof toApiAnswers>;

export type QuoteDiagnosisResult = {
  plans: DiagnosisReportPlan[];
  market: ShareDiagnosis["market"];
  hospital: (QuoteHospital & { uf: string | null }) | null;
};

export interface IPublicQuoteService {
  searchHospitals(input: { teamId: string; supabaseId?: string; uf: string; query: string }): Promise<QuoteHospital[]>;
  simulate(input: { teamId: string; supabaseId?: string; answers: QuoteApiAnswers }): Promise<QuoteDiagnosisResult>;
  createLeadWithQuote(input: {
    teamId: string;
    supabaseId?: string;
    assignedTo: string;
    contact: { name: string; phone: string; phoneCountry: string; email?: string; cnpj?: string };
    customFields?: Record<string, unknown>;
    answers: QuoteApiAnswers;
  }): Promise<{ token: string }>;
}
