import type { Output } from "@/lib/output";

export interface GenerateInvoicePdfInput {
  supabaseId: string;
  invoiceId: string;
}

export interface GenerateInvoicePdfResult {
  pdfBytes: Uint8Array;
  fileName: string;
}

export interface ISubscriptionInvoicePdfUseCase {
  execute(input: GenerateInvoicePdfInput): Promise<Output>;
}
