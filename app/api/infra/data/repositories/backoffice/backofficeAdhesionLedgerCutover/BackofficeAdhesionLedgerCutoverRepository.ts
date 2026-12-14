import { prisma } from "@/app/api/infra/data/prisma"
import { readInstallmentLedger } from "@/lib/backoffice-adhesions/installment-ledger"
import type { IBackofficeAdhesionLedgerCutoverRepository } from "./IBackofficeAdhesionLedgerCutoverRepository"

export class BackofficeAdhesionLedgerCutoverRepository implements IBackofficeAdhesionLedgerCutoverRepository {
  async listWithLiveCharges(): Promise<string[]> {
    const rows = await prisma.backofficeAdhesion.findMany({
      where: {
        status: { not: "canceled" },
        OR: [{ asaasPaymentId: { not: null }, status: { not: "paid" } }, { NOT: { installmentLedger: { equals: [] } } }],
      },
      select: { id: true, status: true, asaasPaymentId: true, installmentLedger: true },
    })
    return rows
      .filter(
        (row) =>
          (row.asaasPaymentId !== null && row.status !== "paid") ||
          readInstallmentLedger(row.installmentLedger).some(
            (entry) => entry.status === "pending" && entry.externalId !== null
          )
      )
      .map((row) => row.id)
  }
}

export const backofficeAdhesionLedgerCutoverRepository = new BackofficeAdhesionLedgerCutoverRepository()
