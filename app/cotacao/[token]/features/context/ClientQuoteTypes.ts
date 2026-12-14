import type { SheetPlan } from "@/components/plan-simulator/PlanSheet";
import type { ShareDiagnosis } from "@/lib/planSimulator/quote";

/** Snapshot congelado no envio: o cliente vê exatamente o que foi enviado. */
export type ClientQuotePlan = SheetPlan & { total: number };

export type ClientQuoteSnapshot = {
  nome: string;
  geradoEm: string;
  uf: string;
  lives: number[];
  filters: {
    acomodacoes: string[];
    coparticipacoes: string[];
    contratacoes: string[];
    hospitalIds: number[];
    mei: boolean;
    valorMin: number | null;
    valorMax: number | null;
  };
  plans: ClientQuotePlan[];
  /** Presente quando a cotação veio da aba Cotação do formulário de captação: mostra o laudo. */
  diagnosis?: ShareDiagnosis;
};

export type ClientQuoteResult =
  | { status: "ok"; snapshot: ClientQuoteSnapshot }
  | { status: "invalid" | "expired"; message: string };
