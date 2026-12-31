/**
 * Etapas da aba Cotação (uma pergunta por tela), validação e ponte com o formulário de lead.
 * Puro: sem React. As regras de validação são as do MVP de diagnóstico.
 */
import { deserializeAgeEntries, serializeAgeEntries } from "@/lib/ageRanges";
import { isValidCNPJ, maskPhone, normalizeLeadPhoneDigits, formatDocumentInput, sanitizeDocumentDigits } from "@/lib/masks";
import { createPhoneContact, isPhoneCountryCode } from "@/lib/phone-contact";
import { formatCurrencyInput, parseCurrencyValue } from "@/lib/lead-form-utils";

export type QuoteMode = "reduction" | "new_plan";
export type CurrentAccommodation = "ward" | "room" | "unknown";
export type DesiredAccommodation = "ward" | "room" | "any";
export type TimeInPlan = "lt6m" | "6m_1y" | "1y_2y" | "gt2y";
export type QuoteHospital = { id: number; nome: string; bairro: string | null; cidade: string | null };

export type QuoteAnswers = {
  sdrId: string;
  name: string;
  phone: string;
  /** País do telefone (ISO); só difere de BR quando vem do formulário de lead. */
  phoneCountry: string;
  email: string;
  cnpj: string;
  mode: QuoteMode | "";
  uf: string;
  /** Uma idade por pessoa, titular primeiro; texto enquanto o SDR digita. */
  ages: string[];
  currentOperator: string;
  currentAccommodation: CurrentAccommodation | "";
  currentHasCopay: "yes" | "no" | "";
  currentMonthlyCents: number | null;
  timeInPlan: TimeInPlan | "";
  desiredAccommodation: DesiredAccommodation | "";
  hospital: QuoteHospital | null;
};

/** Teto de pessoas por cotação, igual ao da API. */
export const MAX_PEOPLE = 30;
const DEFAULT_PHONE_COUNTRY = "BR";

export const EMPTY_ANSWERS: QuoteAnswers = {
  sdrId: "",
  name: "",
  phone: "",
  phoneCountry: DEFAULT_PHONE_COUNTRY,
  email: "",
  cnpj: "",
  mode: "",
  uf: "",
  ages: [""],
  currentOperator: "",
  currentAccommodation: "",
  currentHasCopay: "",
  currentMonthlyCents: null,
  timeInPlan: "",
  desiredAccommodation: "",
  hospital: null,
};

export type StepId =
  | "sdr"
  | "name"
  | "phone"
  | "email"
  | "cnpj"
  | "mode"
  | "uf"
  | "ages"
  | "currentOperator"
  | "currentAccommodation"
  | "currentHasCopay"
  | "currentMonthly"
  | "timeInPlan"
  | "desiredAccommodation"
  | "hospital";

export type ChoiceOption = { value: string; label: string };

/** Mesma lista do simulador (os estados do catálogo). */
export const UF_CHOICES: ChoiceOption[] = [
  { value: "SP", label: "São Paulo" },
  { value: "RJ", label: "Rio de Janeiro" },
  { value: "BA", label: "Bahia" },
  { value: "MG", label: "Minas Gerais" },
  { value: "DF", label: "Distrito Federal" },
];

/** Operadoras da grade "Operadora atual"; os logos vêm de /public/operadoras. */
export const CURRENT_OPERATORS = ["Amil", "Bradesco", "SulAmérica", "Porto Seguro", "Hapvida", "NotreDame", "Alice", "Unimed", "Outra"] as const;

export const CHOICES: Partial<Record<StepId, ChoiceOption[]>> = {
  mode: [
    { value: "reduction", label: "Redução de custo" },
    { value: "new_plan", label: "Novo plano" },
  ],
  uf: UF_CHOICES,
  currentAccommodation: [
    { value: "ward", label: "Enfermaria" },
    { value: "room", label: "Apartamento" },
    { value: "unknown", label: "Não sabe" },
  ],
  currentHasCopay: [
    { value: "yes", label: "Com coparticipação" },
    { value: "no", label: "Sem coparticipação" },
  ],
  timeInPlan: [
    { value: "lt6m", label: "Menos de 6 meses" },
    { value: "6m_1y", label: "6 meses a 1 ano" },
    { value: "1y_2y", label: "1 a 2 anos" },
    { value: "gt2y", label: "Mais de 2 anos" },
  ],
  desiredAccommodation: [
    { value: "ward", label: "Enfermaria" },
    { value: "room", label: "Apartamento" },
    { value: "any", label: "Tanto faz (menor preço)" },
  ],
};

export const STEP_COPY: Record<StepId, { question: string; hint?: string; optional?: boolean }> = {
  sdr: { question: "SDR responsável", hint: "Quem recebe o lead e a cotação no CRM." },
  name: { question: "Nome do cliente" },
  phone: { question: "Telefone" },
  email: { question: "E-mail", hint: "Opcional.", optional: true },
  cnpj: { question: "CNPJ", hint: "Opcional.", optional: true },
  mode: { question: "Tipo de simulação" },
  uf: { question: "Estado" },
  ages: { question: "Idades", hint: "Uma linha por pessoa, titular primeiro." },
  currentOperator: { question: "Operadora atual" },
  currentAccommodation: { question: "Acomodação atual" },
  currentHasCopay: { question: "Coparticipação" },
  currentMonthly: { question: "Valor atual", hint: "Mensalidade total, somando todas as vidas." },
  timeInPlan: { question: "Tempo no plano atual" },
  desiredAccommodation: { question: "Acomodação desejada" },
  hospital: { question: "Hospital de referência", hint: "Opcional. Conferimos se está na rede de cada plano.", optional: true },
};

const BASE_STEPS: StepId[] = ["sdr", "name", "phone", "email", "cnpj", "mode", "uf", "ages"];
const REDUCTION_STEPS: StepId[] = ["currentOperator", "currentAccommodation", "currentHasCopay", "currentMonthly", "timeInPlan"];

export function visibleSteps(answers: Pick<QuoteAnswers, "mode">): StepId[] {
  const middle = answers.mode === "reduction" ? REDUCTION_STEPS : answers.mode === "new_plan" ? ["desiredAccommodation" as const] : [];
  return [...BASE_STEPS, ...middle, "hospital"];
}

export const isChoiceStep = (step: StepId) => step === "sdr" || step === "currentOperator" || !!CHOICES[step];

/** Número sem máscara, no formato que a API espera para o país. */
export const phoneDigits = (phone: string, country: string) =>
  country === DEFAULT_PHONE_COUNTRY ? normalizeLeadPhoneDigits(phone) : phone.replace(/\D/g, "");
export const formatPhone = (value: string, country = DEFAULT_PHONE_COUNTRY) =>
  country === DEFAULT_PHONE_COUNTRY ? maskPhone(value) : phoneDigits(value, country);
export const formatCnpj = (value: string) => formatDocumentInput(sanitizeDocumentDigits(value));
export const formatCents = (cents: number) => (cents / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Lê as idades digitadas: null onde a idade é inválida, para apontar o erro. */
export function parseAges(ages: string[]): Array<number | null> {
  return ages
    .map((value) => value.trim())
    .filter((value) => value !== "")
    .map((value) => (/^\d{1,3}$/.test(value) && Number(value) <= 110 ? Number(value) : null));
}

/** Aplica respostas e descarta o que deixou de valer com elas. */
export function applyAnswerPatch(current: QuoteAnswers, patch: Partial<QuoteAnswers>): QuoteAnswers {
  const next = { ...current, ...patch };
  const changedState = patch.uf !== undefined && patch.uf !== current.uf;
  // O hospital é buscado por estado: o do estado anterior seria ignorado pela API sem aviso.
  if (changedState && patch.hospital === undefined) next.hospital = null;
  if (patch.phone === "") next.phoneCountry = DEFAULT_PHONE_COUNTRY;
  return next;
}

/** Valida a resposta de uma etapa de texto; devolve a mensagem do MVP ou null. */
export function validateStep(step: StepId, answers: QuoteAnswers): string | null {
  switch (step) {
    case "sdr":
      return answers.sdrId ? null : "Escolha o SDR responsável.";
    case "name":
      return answers.name.trim().length >= 2 ? null : "Escreva o nome do cliente.";
    case "phone": {
      if (answers.phoneCountry !== DEFAULT_PHONE_COUNTRY && isPhoneCountryCode(answers.phoneCountry)) {
        return createPhoneContact(answers.phone, answers.phoneCountry) ? null : "Confira o número do telefone.";
      }
      const digits = normalizeLeadPhoneDigits(answers.phone);
      return digits.length >= 10 && digits.length <= 11 ? null : "Confira o número com DDD, por exemplo (11) 98765-4321.";
    }
    case "email":
      return !answers.email.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(answers.email.trim())
        ? null
        : "Confira o e-mail, por exemplo nome@email.com.";
    case "cnpj": {
      const digits = sanitizeDocumentDigits(answers.cnpj);
      if (!digits) return null;
      if (digits.length !== 14) return "O CNPJ tem 14 números. Deixe em branco se o cliente não tiver.";
      return isValidCNPJ(digits) ? null : "Esse CNPJ não é válido. Confira os números ou deixe em branco.";
    }
    case "ages": {
      const ages = parseAges(answers.ages);
      if (!ages.length) return "Informe pelo menos uma idade.";
      if (ages.length > MAX_PEOPLE) return `A cotação aceita até ${MAX_PEOPLE} pessoas. Remova as que passaram do limite.`;
      return ages.some((age) => age === null) ? "Confira as idades: use números de 0 a 110." : null;
    }
    case "currentMonthly":
      if (!answers.currentMonthlyCents) return "Informe o valor que o cliente paga por mês.";
      return answers.currentMonthlyCents < 5000 ? "Esse valor parece baixo. Confira o total mensal de todas as pessoas." : null;
    case "hospital":
      return null;
    default: {
      const value = answers[step as keyof QuoteAnswers];
      return value ? null : "Escolha uma opção.";
    }
  }
}

/** Primeira etapa com resposta inválida, inclusive opcional preenchida errado: é a última checagem antes de simular. */
export function firstInvalidStep(answers: QuoteAnswers): StepId | null {
  return visibleSteps(answers).find((step) => validateStep(step, answers) !== null) ?? null;
}

/** Corpo de `answers` da API (`LeadFormQuoteAnswersSchema`). */
export function toApiAnswers(answers: QuoteAnswers) {
  const reduction = answers.mode === "reduction";
  return {
    mode: answers.mode as QuoteMode,
    uf: answers.uf,
    ages: parseAges(answers.ages).filter((age): age is number => age !== null),
    currentOperator: reduction ? answers.currentOperator || null : null,
    currentAccommodation: reduction ? answers.currentAccommodation || null : null,
    currentHasCopay: reduction && answers.currentHasCopay ? answers.currentHasCopay === "yes" : null,
    currentMonthlyCents: reduction ? answers.currentMonthlyCents : null,
    timeInPlan: reduction ? answers.timeInPlan || null : null,
    desiredAccommodation: reduction ? null : answers.desiredAccommodation || null,
    hospitalId: answers.hospital?.id ?? null,
  };
}

/** Campos do formulário de lead que a aba Cotação também usa (mesmo lead). */
export type SharedLeadFields = {
  name?: string;
  phone?: string;
  phoneCountry?: string;
  email?: string;
  cnpj?: string;
  age?: string;
  currentHealthPlan?: string;
  currentValue?: string;
  referenceHospital?: string;
  responsible?: string;
};

const normalizeName = (name = "") => name.trim().replace(/\s+/g, " ").toLowerCase();

/** Identidade do telefone com o país: o mesmo número nacional existe em países diferentes. */
function phoneIdentity(phone = "", country = ""): string {
  const phoneCountry = country || DEFAULT_PHONE_COUNTRY;
  const digits = phoneDigits(phone, phoneCountry);
  if (!digits) return "";
  const contact = isPhoneCountryCode(phoneCountry) ? createPhoneContact(digits, phoneCountry) : null;
  return contact?.phoneE164 ?? `${phoneCountry}:${digits}`;
}

/** O formulário de lead já identifica outra pessoa? O telefone decide; sem os dois telefones, vale o nome. */
export function isDifferentClient(answers: QuoteAnswers, lead: SharedLeadFields): boolean {
  const quotePhone = phoneIdentity(answers.phone, answers.phoneCountry);
  const leadPhone = phoneIdentity(lead.phone, lead.phoneCountry);
  if (quotePhone && leadPhone) return quotePhone !== leadPhone;
  const quoteName = normalizeName(answers.name);
  const leadName = normalizeName(lead.name);
  return !!quoteName && !!leadName && quoteName !== leadName;
}

/** Preenche só o que a cotação ainda não tem, a partir do que já foi digitado no formulário de lead. */
export function mergeFromLeadForm(answers: QuoteAnswers, lead: SharedLeadFields): QuoteAnswers {
  const ages = deserializeAgeEntries(lead.age ?? "").flatMap((entry) => Array.from({ length: entry.count }, () => String(entry.age)));
  const operator = CURRENT_OPERATORS.find((name) => name !== "Outra" && lead.currentHealthPlan?.toLowerCase().includes(name.toLowerCase()));
  const valueReais = lead.currentValue ? parseCurrencyValue(lead.currentValue) : null;
  const phoneFromLead = !answers.phone && lead.phone ? lead.phone : null;
  const leadCountry = lead.phoneCountry || DEFAULT_PHONE_COUNTRY;
  const hasAges = answers.ages.some((age) => age.trim() !== "");
  return {
    ...answers,
    sdrId: answers.sdrId || lead.responsible || "",
    name: answers.name || lead.name || "",
    phone: phoneFromLead ? formatPhone(phoneFromLead, leadCountry) : answers.phone,
    phoneCountry: phoneFromLead ? leadCountry : answers.phoneCountry,
    email: answers.email || lead.email || "",
    cnpj: answers.cnpj || (lead.cnpj ? formatCnpj(lead.cnpj) : ""),
    ages: hasAges || !ages.length ? answers.ages : ages,
    currentOperator: answers.currentOperator || operator || "",
    currentMonthlyCents: answers.currentMonthlyCents ?? (valueReais ? Math.round(valueReais * 100) : null),
  };
}

/** O que a cotação devolve ao formulário de lead; só campos ainda vazios lá. */
export function leadFormPatch(answers: QuoteAnswers, lead: SharedLeadFields): SharedLeadFields {
  const patch: SharedLeadFields = {};
  const ages = parseAges(answers.ages).filter((age): age is number => age !== null);
  if (!lead.name && answers.name.trim()) patch.name = answers.name.trim();
  if (!lead.phone && answers.phone) {
    patch.phone = answers.phone;
    patch.phoneCountry = answers.phoneCountry;
  }
  if (!lead.email && answers.email.trim()) patch.email = answers.email.trim();
  if (!lead.cnpj && answers.cnpj) patch.cnpj = answers.cnpj;
  if (!lead.responsible && answers.sdrId) patch.responsible = answers.sdrId;
  if (!lead.age && ages.length) {
    const counts = new Map<number, number>();
    for (const age of ages) counts.set(age, (counts.get(age) ?? 0) + 1);
    patch.age = serializeAgeEntries([...counts].map(([age, count]) => ({ age, count })));
  }
  // "Plano atual" do formulário só aceita a lista do backoffice: a operadora da cotação não volta para lá.
  if (!lead.currentValue && answers.mode === "reduction" && answers.currentMonthlyCents) {
    patch.currentValue = formatCurrencyInput(String(answers.currentMonthlyCents));
  }
  if (!lead.referenceHospital && answers.hospital) patch.referenceHospital = answers.hospital.nome;
  return patch;
}
