import { describe, expect, it } from "bun:test";
import { PUBLIC_QUOTE_CREATE_PER_IP_LIMIT, publicQuoteRateLimits } from "./rateLimit";

describe("publicQuoteRateLimits", () => {
  it("criação divide o teto por time com o formulário de lead", () => {
    const limits = publicQuoteRateLimits("team-1", "ip-a", "quote-create", PUBLIC_QUOTE_CREATE_PER_IP_LIMIT);
    expect(limits).toEqual([
      { key: "lead-form-quote-create:team-1:ip-a", options: { limit: 60, windowMs: 600_000 } },
      // Mesma chave do `lead-form/route.ts`: um envio pela aba Cotação gasta a mesma cota.
      { key: "lead-form-team:team-1", options: { limit: 200, windowMs: 3_600_000 } },
    ]);
  });

  it("busca e simulação só têm o teto por IP+time", () => {
    expect(publicQuoteRateLimits("team-1", "ip-a", "quote-simulate", 60)).toEqual([
      { key: "lead-form-quote-simulate:team-1:ip-a", options: { limit: 60, windowMs: 600_000 } },
    ]);
  });
});
