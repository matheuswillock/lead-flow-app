/**
 * Texto e números do laudo de diagnóstico, sem React. O mesmo modelo serve à visão do SDR
 * (aba Cotação) e à do cliente (/cotacao/<token>), que só diferem nas ações.
 */
import { AGE_BANDS } from "@/lib/planSimulator/planSimulator";
import type { ShareDiagnosis, SnapshotPlan } from "@/lib/planSimulator/quote";
import { planOperatorLogoPath } from "@/lib/planCatalog/planCatalogTransform";

export type DiagnosisReportPlan = SnapshotPlan & { hasRef: boolean };

export type DiagnosisReportData = Pick<
  ShareDiagnosis,
  | "mode"
  | "firstName"
  | "ages"
  | "currentOperator"
  | "currentAccommodation"
  | "currentHasCopay"
  | "timeInPlan"
  | "desiredAccommodation"
  | "hospital"
  | "market"
> & {
  uf: string;
  plans: DiagnosisReportPlan[];
  /** ISO da geração (simulação na hora ou data do link do cliente). */
  generatedAt: string;
};

export type FindingTone = "neutral" | "good" | "bad";
export type FindingIcon = "money" | "info" | "check" | "clock" | "hospital";
/** Trechos de texto; `strong` vira negrito. Evita HTML montado em string. */
export type RichText = Array<string | { strong: string; numeric?: boolean }>;
export type Finding = { tone: FindingTone; icon: FindingIcon; text: RichText };

export type ComparisonBar = { key: string; label: string; logoPath: string | null; value: number; width: number; note: string | null; current: boolean };

export type DiagnosisCard = {
  plan: DiagnosisReportPlan;
  ribbon: string | null;
  perPerson: number | null;
  savings: { monthly: number; ratio: number; low: boolean } | { above: number } | null;
  reference: { hospitalName: string; inNetwork: boolean; services: string } | null;
  ageRows: { label: string; age: number; price: number | null }[];
  networkInState: { nome: string; detail: string }[];
};

export type DiagnosisReportModel = {
  hero: { title: string; big: { value: number; suffix: string } | null; sub: RichText };
  dateLabel: string;
  comparisonTitle: string;
  bars: ComparisonBar[];
  facts: { label: string; value: string; detail: string }[];
  findings: Finding[];
  cardsTitle: string;
  cardsLead: string;
  cards: DiagnosisCard[];
  stateIn: string;
  lives: number;
};

const UF_NAME: Record<string, string> = {
  SP: "São Paulo",
  RJ: "Rio de Janeiro",
  BA: "Bahia",
  MG: "Minas Gerais",
  DF: "Distrito Federal",
};
const UF_IN: Record<string, string> = {
  SP: "em São Paulo",
  RJ: "no Rio de Janeiro",
  BA: "na Bahia",
  MG: "em Minas Gerais",
  DF: "no Distrito Federal",
};
const COUNT_WORD = ["nenhuma", "uma", "duas", "três"];
const TIME_IN_PLAN: Record<string, { label: string; index: number }> = {
  lt6m: { label: "menos de 6 meses", index: 0 },
  "6m_1y": { label: "de 6 meses a 1 ano", index: 1 },
  "1y_2y": { label: "de 1 a 2 anos", index: 2 },
  gt2y: { label: "mais de 2 anos", index: 3 },
};
const SERVICE_LABEL: Record<string, string> = {
  H: "Internação",
  M: "Maternidade",
  PS: "Pronto-socorro",
  PSP: "PS infantil",
  PSA: "PS adulto",
  PA: "Pronto atendimento",
  LAB: "Laboratório",
};

export const ufName = (uf: string) => UF_NAME[uf] ?? uf;
export const ufIn = (uf: string) => UF_IN[uf] ?? `em ${uf}`;

export const brl0 = (value: number) => value.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
export const brl2 = (value: number) =>
  value.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2, maximumFractionDigits: 2 });

const people = (n: number) => `${n} ${n === 1 ? "pessoa" : "pessoas"}`;
const yearsOld = (age: number) => `${age} ${age === 1 ? "ano" : "anos"}`;

function bandFor(age: number): string {
  if (age <= 18) return AGE_BANDS[0];
  if (age >= 59) return AGE_BANDS[AGE_BANDS.length - 1];
  return AGE_BANDS[Math.floor((age - 19) / 5) + 1];
}

/** "H¹,PS" -> "Internação · Pronto-socorro" (marcas de nota removidas, sem repetição). */
export function servicesLabel(codes: string[]): string {
  const labels = codes.map((code) => {
    const clean = code.replace(/[¹²*]/g, "");
    return SERVICE_LABEL[clean] ?? clean;
  });
  return [...new Set(labels)].join(" · ");
}

function dateLabel(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" });
}

function currentPlanDetail(data: DiagnosisReportData): string {
  const parts = [
    data.currentAccommodation === "room" ? "Apartamento" : data.currentAccommodation === "ward" ? "Enfermaria" : "",
    data.currentHasCopay === true ? "Com coparticipação" : data.currentHasCopay === false ? "Sem coparticipação" : "",
  ];
  return parts.filter(Boolean).join(" · ");
}

type ModeSection = Pick<DiagnosisReportModel, "hero" | "bars" | "comparisonTitle" | "cardsLead" | "findings">;

function reductionSection(data: DiagnosisReportData, market: NonNullable<DiagnosisReportData["market"]>, lives: number, stateIn: string): ModeSection {
  const plans = data.plans;
  const current = market.current;
  const best = plans.length ? Math.max(...plans.map((p) => current - p.total)) : 0;
  const maxValue = Math.max(current, ...plans.map((p) => p.total), 1);
  const operator = data.currentOperator && data.currentOperator !== "Outra" ? data.currentOperator : null;
  const bars: ComparisonBar[] = [
    // Operadora sem logo no catálogo (ex.: Unimed) cai no nome pelo fallback do componente.
    { key: "current", label: operator ?? "Plano atual", logoPath: operator ? planOperatorLogoPath(operator) : null, value: current, width: (current / maxValue) * 100, note: "hoje", current: true },
    ...plans.map((p) => ({
      key: p.chave,
      label: p.operadora,
      logoPath: p.logoPath,
      value: p.total,
      width: (p.total / maxValue) * 100,
      note: p.total < current ? `−${Math.round((1 - p.total / current) * 100)}%` : null,
      current: false,
    })),
  ];
  const hero: DiagnosisReportModel["hero"] =
    best > 0
      ? {
          title: data.firstName ? `${data.firstName}, você pode economizar até` : "Você pode economizar até",
          big: { value: best, suffix: "/mês" },
          sub: ["São ", { strong: brl0(best * 12), numeric: true }, ` por ano para ${people(lives)} ${stateIn}.`],
        }
      : {
          title: "O seu plano já está com um bom preço",
          big: null,
          sub: ["Não encontramos opções mais baratas nas operadoras que recomendamos. Veja abaixo as alternativas mais próximas."],
        };
  const findings: Finding[] = [
    {
      tone: "neutral",
      icon: "money",
      text: ["Hoje você paga ", { strong: brl2(current), numeric: true }, " por mês, em média ", { strong: brl2(current / lives), numeric: true }, " por pessoa."],
    },
  ];
  const marketFinding = marketComparison(market, stateIn);
  if (marketFinding) findings.push(marketFinding);
  const time = data.timeInPlan ? TIME_IN_PLAN[data.timeInPlan] : null;
  if (time) findings.push(timeInPlanFinding(time));
  return {
    hero,
    bars,
    comparisonTitle: "Mensalidade total, hoje × opções simuladas",
    cardsLead: market.noSave
      ? "Alternativas mais próximas do seu valor atual nas operadoras que recomendamos."
      : "Buscamos planos de operadoras sólidas com economia na faixa de 25% a 30%, mantendo o padrão do seu plano.",
    findings,
  };
}

function marketComparison(market: NonNullable<DiagnosisReportData["market"]>, stateIn: string): Finding | null {
  const { median, count, current } = market;
  if (count < 5 || median <= 0) return null;
  const diff = current / median - 1;
  if (diff > 0.05) {
    return {
      tone: "bad",
      icon: "info",
      text: [`Para o seu perfil, a mensalidade do meio do mercado ${stateIn} é `, { strong: brl0(median), numeric: true }, ` (${count} tabelas comparadas). Você paga `, { strong: `${Math.round(diff * 100)}% acima` }, " desse valor."],
    };
  }
  if (diff < -0.05) {
    return {
      tone: "good",
      icon: "check",
      text: [`Para o seu perfil, a mensalidade do meio do mercado ${stateIn} é `, { strong: brl0(median), numeric: true }, ". Você já paga ", { strong: `${Math.round(-diff * 100)}% abaixo` }, " desse valor."],
    };
  }
  return {
    tone: "neutral",
    icon: "info",
    text: [`Você paga perto da mensalidade do meio do mercado para o seu perfil ${stateIn} (`, { strong: brl0(median), numeric: true }, ")."],
  };
}

function timeInPlanFinding(time: { label: string; index: number }): Finding {
  const text =
    time.index >= 2
      ? `Você está no plano há ${time.label}. Quem troca de operadora com esse tempo costuma conseguir aproveitamento de carências, conforme a regra de cada operadora.`
      : time.index === 1
        ? `Você está no plano há ${time.label}. Algumas operadoras já analisam redução de carências na troca; confirmamos isso na proposta.`
        : `Você está no plano há ${time.label}. Com pouco tempo, a nova operadora pode aplicar carências; vale combinar o melhor momento da troca.`;
  return { tone: time.index >= 2 ? "good" : "neutral", icon: "clock", text: [text] };
}

function newPlanSection(data: DiagnosisReportData, lives: number, stateIn: string, ageList: string): ModeSection {
  const plans = data.plans;
  const totals = plans.map((p) => p.total);
  const min = totals.length ? Math.min(...totals) : 0;
  const max = Math.max(...totals, 1);
  const average = plans.length ? plans.reduce((sum, p) => sum + p.total / lives, 0) / plans.length : 0;
  return {
    hero: {
      title: `${data.firstName ? `${data.firstName}, plano` : "Plano"} de saúde para ${lives > 1 ? "a sua família" : "você"} a partir de`,
      big: { value: min, suffix: "/mês" },
      sub: [`${people(lives)} ${stateIn}, média de `, { strong: brl0(min / lives), numeric: true }, " por pessoa na opção mais em conta."],
    },
    bars: plans.map((p) => ({
      key: p.chave,
      label: p.operadora,
      logoPath: p.logoPath,
      value: p.total,
      width: (p.total / max) * 100,
      note: `${brl0(p.total / lives)}/pessoa`,
      current: false,
    })),
    comparisonTitle: "Mensalidade total das opções simuladas",
    cardsLead: "Escolhemos planos com média perto de R$ 200 por pessoa, equilibrando preço e rede.",
    findings: [
      {
        tone: "neutral",
        icon: "money",
        text:
          plans.length > 1
            ? [`Para ${people(lives)} (${ageList}), as ${COUNT_WORD[plans.length] ?? plans.length} opções ficam entre `, { strong: brl0(min), numeric: true }, " e ", { strong: brl0(max), numeric: true }, " por mês."]
            : [`Para ${people(lives)} (${ageList}), a opção fica em `, { strong: brl0(min), numeric: true }, " por mês."],
      },
      average <= 240
        ? { tone: "good", icon: "check", text: ["A média é de ", { strong: brl0(average), numeric: true }, " por pessoa, uma faixa que cabe no orçamento de quem está contratando o primeiro plano."] }
        : { tone: "neutral", icon: "info", text: ["A média é de ", { strong: brl0(average), numeric: true }, " por pessoa. As faixas etárias mais altas pesam no valor; escolhemos as opções mais equilibradas para o seu perfil."] },
    ],
  };
}

function hospitalFinding(data: DiagnosisReportData): Finding | null {
  if (!data.hospital) return null;
  const covered = data.plans.filter((p) => p.hasRef).length;
  return covered
    ? { tone: "good", icon: "hospital", text: ["O ", { strong: data.hospital.nome }, ` está na rede de ${covered === data.plans.length ? "todas as" : `${covered} das`} ${data.plans.length} opções.`] }
    : { tone: "bad", icon: "hospital", text: ["O ", { strong: data.hospital.nome }, " não está na rede dessas opções. Podemos buscar planos que o incluam, normalmente com valor maior."] };
}

const ACCOMMODATION_LABEL = { room: "Apartamento", ward: "Enfermaria", any: "Tanto faz" } as const;

function buildFacts(data: DiagnosisReportData, lives: number, ageList: string): DiagnosisReportModel["facts"] {
  const planFact =
    data.mode === "reduction"
      ? { label: "Plano atual", value: data.currentOperator && data.currentOperator !== "Outra" ? data.currentOperator : "Outra operadora", detail: currentPlanDetail(data) }
      : { label: "Acomodação", value: ACCOMMODATION_LABEL[data.desiredAccommodation ?? "any"], detail: "Escolhida por você" };
  return [
    { label: "Vidas", value: people(lives), detail: ageList },
    { label: "Estado", value: ufName(data.uf), detail: "Tabela e rede do estado" },
    planFact,
    {
      label: "Hospital de referência",
      value: data.hospital?.nome ?? "Sem preferência",
      detail: data.hospital ? [data.hospital.bairro, data.hospital.cidade].filter(Boolean).join(" · ") : "Conferimos a rede geral",
    },
  ];
}

function savingsFor(current: number | null, total: number): DiagnosisCard["savings"] {
  if (current == null) return null;
  const diff = current - total;
  return diff > 0 ? { monthly: diff, ratio: diff / current, low: diff / current < 0.15 } : { above: -diff };
}

function buildCard(data: DiagnosisReportData, plan: DiagnosisReportPlan, index: number, lives: number, current: number | null): DiagnosisCard {
  const hospitalEntry = data.hospital ? plan.rede.hospitais.find((h) => h.id === data.hospital?.id) : undefined;
  return {
    plan,
    ribbon: index === 0 ? (data.mode === "reduction" ? "Melhor equilíbrio" : "Mais recomendado") : null,
    perPerson: lives > 1 ? plan.total / lives : null,
    savings: savingsFor(current, plan.total),
    reference: data.hospital
      ? { hospitalName: data.hospital.nome, inNetwork: plan.hasRef, services: hospitalEntry ? servicesLabel(hospitalEntry.siglas) : "" }
      : null,
    ageRows: data.ages.map((age, k) => ({
      label: k === 0 ? "Titular" : `Pessoa ${k + 1}`,
      age,
      price: plan.precos[bandFor(age)] ?? null,
    })),
    networkInState: plan.rede.hospitais
      .filter((h) => h.uf === data.uf)
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
      .map((h) => ({ nome: h.nome, detail: [h.bairro, h.cidade].filter(Boolean).join(", ") })),
  };
}

export function buildDiagnosisReportModel(data: DiagnosisReportData): DiagnosisReportModel {
  const lives = data.ages.length;
  const stateIn = ufIn(data.uf);
  const ageList = data.ages.map(yearsOld).join(", ");
  const section =
    data.mode === "reduction" && data.market
      ? reductionSection(data, data.market, lives, stateIn)
      : newPlanSection(data, lives, stateIn, ageList);
  const hospital = hospitalFinding(data);
  const findings: Finding[] = [
    ...section.findings,
    ...(hospital ? [hospital] : []),
    {
      tone: "neutral",
      icon: "info",
      text: ["Os valores são de planos empresariais (PME), que pedem CNPJ ou MEI ativo e costumam custar menos que os planos individuais."],
    },
  ];
  const current = data.mode === "reduction" ? data.market?.current ?? null : null;

  return {
    ...section,
    findings,
    dateLabel: dateLabel(data.generatedAt),
    facts: buildFacts(data, lives, ageList),
    cardsTitle: data.plans.length === 3 ? "Três opções selecionadas para você" : "Opções selecionadas para você",
    cards: data.plans.map((plan, index) => buildCard(data, plan, index, lives, current)),
    stateIn,
    lives,
  };
}

/** Laudo do cliente a partir do snapshot do link: planos na ordem do diagnóstico, sem dados de contato. */
export function diagnosisReportFromSnapshot(snapshot: {
  uf: string;
  geradoEm: string;
  plans: SnapshotPlan[];
  diagnosis: ShareDiagnosis;
}): DiagnosisReportData {
  const byChave = new Map(snapshot.plans.map((plan) => [plan.chave, plan]));
  const plans: DiagnosisReportPlan[] = [];
  for (const pick of snapshot.diagnosis.picks) {
    const plan = byChave.get(pick.chave);
    if (plan) plans.push({ ...plan, hasRef: pick.hasRef });
  }
  const { diagnosis } = snapshot;
  return {
    mode: diagnosis.mode,
    firstName: diagnosis.firstName,
    uf: snapshot.uf,
    ages: diagnosis.ages,
    currentOperator: diagnosis.currentOperator,
    currentAccommodation: diagnosis.currentAccommodation,
    currentHasCopay: diagnosis.currentHasCopay,
    timeInPlan: diagnosis.timeInPlan,
    desiredAccommodation: diagnosis.desiredAccommodation,
    hospital: diagnosis.hospital,
    market: diagnosis.market,
    plans,
    generatedAt: snapshot.geradoEm,
  };
}
