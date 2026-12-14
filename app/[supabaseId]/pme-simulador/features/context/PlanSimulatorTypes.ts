import type { SimulationFilters } from "@/lib/planSimulator/planSimulator";
import type { SheetPlan } from "@/components/plan-simulator/PlanSheet";

export type QuoteState = {
  lives: number[];
  uf: string;
  filters: SimulationFilters;
  sel: string[];
};

export type QuoteSummary = { min: number | null; nops: number; vidas: number };

export type QuoteLeadSummary = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  cnpj: string | null;
  leadCode: string;
};

export type QuoteListItem = {
  id: string;
  nome: string;
  leadId: string | null;
  lead: QuoteLeadSummary | null;
  uf: string | null;
  vidas: number;
  selecionados: number;
  resumo: QuoteSummary | null;
  /** "public_lead_form" = montada na aba Cotação do formulário de captação. */
  source?: "simulator" | "public_lead_form";
  updatedAt: string;
};

export type QuoteDetail = {
  id: string;
  nome: string;
  leadId: string | null;
  lead: QuoteLeadSummary | null;
  state: QuoteState | null;
  resumo: QuoteSummary | null;
  createdAt: string;
  updatedAt: string;
};

export type SimulationRow = {
  chave: string;
  operadora: string;
  logoPath: string;
  produto: string;
  precos: Record<string, number>;
  /** Tipos de regra do plano (ex.: "Exemplos de Reembolso"), sem os textos. */
  regrasTipos: string[];
  plano: string;
  tabela: string;
  acomodacao: string;
  contratacao: string;
  coparticipacao: string;
  coparticipacaoTabela: string;
  aceitaMei: boolean;
  vidasMin: number;
  vidasMax: number;
  total: number;
};

export type FacetCounts = {
  acomodacoes: Record<string, number>;
  coparticipacoes: Record<string, number>;
  contratacoes: Record<string, number>;
};

export type SimulationResponse = {
  rows: SimulationRow[];
  totalVidas: number;
  ocultosPorVidas: number;
  ocultosPorValor: number;
  facets: FacetCounts;
};

/** Detalhe do plano: mesmo formato da folha de detalhes. */
export type PlanDetail = SheetPlan;

export type ProviderHit = { id: number; nome: string; cidade: string | null; uf: string | null; bairro: string | null };

export type PlanSimulatorView = "home" | "wizard" | "results";

export const UF_OPTIONS = [
  { uf: "SP", nome: "São Paulo", capital: "São Paulo" },
  { uf: "RJ", nome: "Rio de Janeiro", capital: "Rio de Janeiro" },
  { uf: "BA", nome: "Bahia", capital: "Salvador" },
  { uf: "MG", nome: "Minas Gerais", capital: "Belo Horizonte" },
  { uf: "DF", nome: "Distrito Federal", capital: "Brasília" },
] as const;

export const AGE_BAND_LABELS = ["00 a 18", "19 a 23", "24 a 28", "29 a 33", "34 a 38", "39 a 43", "44 a 48", "49 a 53", "54 a 58", "59 ou mais"] as const;

export const QUOTE_MAX_SELECTED = 40;
