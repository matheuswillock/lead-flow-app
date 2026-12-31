import { z } from "zod";
import { isPhoneCountryCode } from "@/lib/phone-contact";

const MAX_PEOPLE = 30;

/** Rastreio é acessório: valor longo demais é cortado, nunca impede criar o lead. */
const trackingText = (maxLength: number) =>
  z.string().nullish().transform((val) => val?.slice(0, maxLength) || undefined);

const teamScope = {
  teamId: z.string().uuid("teamId deve ser um UUID válido"),
  supabaseId: z.string().uuid("supabaseId deve ser um UUID válido").nullish().transform((val) => val || undefined),
};

/** Respostas da aba Cotação. Valores em reais saem de centavos para evitar arredondamento no navegador. */
export const LeadFormQuoteAnswersSchema = z
  .object({
    mode: z.enum(["reduction", "new_plan"]),
    uf: z.string().regex(/^[A-Z]{2}$/, "Estado inválido"),
    ages: z.array(z.number().int().min(0).max(110)).min(1, "Informe pelo menos uma idade.").max(MAX_PEOPLE, `A cotação aceita até ${MAX_PEOPLE} pessoas.`),
    currentOperator: z.string().trim().max(80).nullish().transform((val) => val || null),
    currentAccommodation: z.enum(["ward", "room", "unknown"]).nullish().transform((val) => val ?? null),
    currentHasCopay: z.boolean().nullish().transform((val) => val ?? null),
    currentMonthlyCents: z.number().int().min(5000, "Confira o valor mensal atual.").max(99_999_999).nullish(),
    timeInPlan: z.enum(["lt6m", "6m_1y", "1y_2y", "gt2y"]).nullish().transform((val) => val ?? null),
    desiredAccommodation: z.enum(["ward", "room", "any"]).nullish().transform((val) => val ?? null),
    hospitalId: z.number().int().nonnegative().nullish().transform((val) => val ?? null),
  })
  .refine((data) => data.mode !== "reduction" || data.currentMonthlyCents != null, {
    message: "Informe o valor que o cliente paga por mês.",
    path: ["currentMonthlyCents"],
  });

export type LeadFormQuoteAnswers = z.infer<typeof LeadFormQuoteAnswersSchema>;

export const LeadFormQuoteSimulateSchema = z.object({ ...teamScope, answers: LeadFormQuoteAnswersSchema });

export const LeadFormQuoteCreateSchema = z.object({
  ...teamScope,
  assignedTo: z.string().uuid("Escolha o SDR responsável."),
  contact: z.object({
    name: z.string().trim().min(2, "Escreva o nome do cliente.").max(120),
    phone: z.string().trim().min(8, "Confira o telefone com DDD.").max(20),
    phoneCountry: z.string().refine(isPhoneCountryCode, "País do telefone inválido.").optional(),
    email: z.string().trim().email("Confira o e-mail.").max(254).nullish().or(z.literal("")).transform((val) => val || undefined),
    cnpj: z.string().trim().max(20).nullish().transform((val) => val || undefined),
  }),
  customFields: z.record(z.string(), z.unknown()).optional(),
  answers: LeadFormQuoteAnswersSchema,
  utmSource: trackingText(200),
  utmMedium: trackingText(200),
  utmCampaign: trackingText(200),
  landingUrl: trackingText(2000),
  referrer: trackingText(2000),
});

export type LeadFormQuoteCreateRequest = z.infer<typeof LeadFormQuoteCreateSchema>;

export const LeadFormQuoteHospitalsQuerySchema = z.object({
  ...teamScope,
  uf: z.string().regex(/^[A-Z]{2}$/, "Estado inválido"),
  q: z.string().trim().min(2).max(80),
});
