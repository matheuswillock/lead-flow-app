import { describe, expect, it } from "bun:test";
import { Output } from "@/lib/output";
import type { ISubscriptionInvoicePdfRepository } from "@/app/api/infra/data/repositories/subscriptionInvoicePdf/ISubscriptionInvoicePdfRepository";
import type { IInvoicePdfService, InvoicePdfDocumentInput } from "@/app/api/services/invoicePdf/IInvoicePdfService";
import { SubscriptionInvoicePdfUseCase, type ISubscriptionInvoiceSource } from "./SubscriptionInvoicePdfUseCase";
import type { GenerateInvoicePdfResult } from "./ISubscriptionInvoicePdfUseCase";

describe("SubscriptionInvoicePdfUseCase", () => {
  it("gera o PDF e o nome do arquivo quando a fatura existe", async () => {
    let capturedInput: InvoicePdfDocumentInput | undefined;

    const repo: ISubscriptionInvoicePdfRepository = {
      async findBillingCustomerBySupabaseId() {
        return {
          name: "Matheus",
          email: "matheus@example.com",
          cpfCnpj: "12345678909",
        };
      },
    };

    const source: ISubscriptionInvoiceSource = {
      async getInvoices() {
        return new Output(true, [], [], [
          {
            id: "inv_1",
            invoiceNumber: "FAT/2026-01",
            status: "CONFIRMED",
            value: 139.6,
            dueDate: "2026-12-05",
            paymentDate: "2026-12-05",
            description: "Plano Manager",
            billingType: "PIX",
          },
        ]);
      },
      async getSubscription() {
        return new Output(true, [], [], {
          id: "sub_1",
          status: "active",
          cycleLabel: "Mensal",
          nextDueDate: "2027-01-05",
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
        });
      },
    };

    const pdfService: IInvoicePdfService = {
      async generate(input) {
        capturedInput = input;
        return new Uint8Array([37, 80, 68, 70]);
      },
    };

    const useCase = new SubscriptionInvoicePdfUseCase(repo, source, pdfService);
    const output = await useCase.execute({ supabaseId: "user-1", invoiceId: "inv_1" });

    expect(output.isValid).toBe(true);
    const result = output.result as GenerateInvoicePdfResult;
    expect(result.fileName).toBe("fatura-corretor-studio-FAT-2026-01.pdf");
    expect(result.pdfBytes).toEqual(new Uint8Array([37, 80, 68, 70]));
    expect(capturedInput?.billingSummary?.totalPrice).toBe(139.6);
  });

  it("retorna erro quando a fatura não existe", async () => {
    const repo: ISubscriptionInvoicePdfRepository = {
      async findBillingCustomerBySupabaseId() {
        return { name: "Matheus", email: "matheus@example.com" };
      },
    };
    const source: ISubscriptionInvoiceSource = {
      async getInvoices() {
        return new Output(true, [], [], []);
      },
      async getSubscription() {
        return new Output(true, [], [], null);
      },
    };
    const pdfService: IInvoicePdfService = {
      async generate() {
        return new Uint8Array();
      },
    };

    const useCase = new SubscriptionInvoicePdfUseCase(repo, source, pdfService);
    const output = await useCase.execute({ supabaseId: "user-1", invoiceId: "inv_missing" });

    expect(output.isValid).toBe(false);
    expect(output.errorMessages).toContain("Fatura não encontrada");
  });
});
