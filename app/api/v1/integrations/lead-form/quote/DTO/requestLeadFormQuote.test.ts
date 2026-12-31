import { describe, expect, it } from "bun:test";
import { LeadFormQuoteAnswersSchema, LeadFormQuoteCreateSchema } from "./requestLeadFormQuote";

const answers = { mode: "new_plan", uf: "SP", ages: [34] };
const body = {
  teamId: "11111111-1111-4111-8111-111111111111",
  assignedTo: "22222222-2222-4222-8222-222222222222",
  contact: { name: "Maria Souza", phone: "11987654321" },
  answers,
};

describe("LeadFormQuoteCreateSchema", () => {
  it("rastreio longo é cortado, nunca impede criar o lead", () => {
    const result = LeadFormQuoteCreateSchema.safeParse({
      ...body,
      landingUrl: `https://app.test/?q=${"a".repeat(3000)}`,
      referrer: "r".repeat(3000),
      utmSource: "s".repeat(500),
    });
    expect(result.success).toBe(true);
    expect(result.data?.landingUrl).toHaveLength(2000);
    expect(result.data?.referrer).toHaveLength(2000);
    expect(result.data?.utmSource).toHaveLength(200);
  });

  it("aceita o país do telefone e recusa país inexistente", () => {
    const withCountry = (phoneCountry: string) =>
      LeadFormQuoteCreateSchema.safeParse({ ...body, contact: { ...body.contact, phoneCountry } });
    expect(withCountry("US").data?.contact.phoneCountry).toBe("US");
    expect(withCountry("ZZZ").success).toBe(false);
  });
});

describe("LeadFormQuoteAnswersSchema", () => {
  it("explica em português o limite de pessoas", () => {
    const result = LeadFormQuoteAnswersSchema.safeParse({ ...answers, ages: Array(31).fill(34) });
    expect(result.error?.issues[0]?.message).toContain("até 30 pessoas");
  });
});
