import { describe, expect, it } from "bun:test";
import { PDFDocument } from "pdf-lib";
import { InvoicePdfService } from "./InvoicePdfService";

describe("InvoicePdfService", () => {
  const service = new InvoicePdfService();

  it("gera um PDF válido com todos os detalhes da fatura, cliente e plano", async () => {
    const bytes = await service.generate({
      invoice: {
        id: "pay_123456",
        invoiceNumber: "FAT-2026-001",
        status: "CONFIRMED",
        value: 139.6,
        dueDate: "2026-12-05",
        paymentDate: "2026-12-05",
        description: "Fatura de Dezembro — Plano Manager + 2 times extras",
        billingType: "CREDIT_CARD",
      },
      customer: {
        name: "Matheus Willock",
        email: "matheus@corretorstudio.com",
        cpfCnpj: "12345678909",
        phone: "11999998888",
        address: {
          street: "Av. Paulista",
          number: "1000",
          complement: "Conj 42",
          neighborhood: "Bela Vista",
          city: "São Paulo",
          state: "SP",
          postalCode: "01310-100",
        },
      },
      subscription: {
        id: "sub_987",
        status: "active",
        cycleLabel: "Mensal",
        nextDueDate: "2027-01-05",
        description: "Plano Manager + 2 times extras",
        creditCard: { brand: "VISA", last4: "4242" },
      },
      billingSummary: {
        basePrice: 59.9,
        extraTeamsPrice: 59.8,
        extraUsersPrice: 19.9,
        billableTeams: 2,
        billableUsers: 1,
        totalTeamSlots: 3,
        usedTeamSlots: 3,
        totalUserSlots: 2,
        usedUserSlots: 2,
        hasUnlimitedUsers: false,
        totalPrice: 139.6,
      },
      generatedAt: new Date("2026-12-07T18:00:00.000Z"),
    });

    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(bytes.length).toBeGreaterThan(1000);
    const header = Buffer.from(bytes.slice(0, 5)).toString("ascii");
    expect(header).toBe("%PDF-");

    const loaded = await PDFDocument.load(bytes);
    expect(loaded.getPageCount()).toBe(1);
  });

  it("gera PDF válido mesmo sem billingSummary/subscription e sanitiza caracteres fora do WinAnsi", async () => {
    const bytes = await service.generate({
      invoice: {
        id: "pay_min",
        status: "OVERDUE",
        value: 59.9,
        dueDate: "2026-12-01",
        description: "Assinatura 🚀 Corretor Studio",
        billingType: "PIX",
      },
      customer: {
        name: "Cliente Teste",
        email: "cliente@example.com",
      },
      subscription: null,
      billingSummary: null,
    });

    const loaded = await PDFDocument.load(bytes);
    expect(loaded.getPageCount()).toBe(1);
  });
});
