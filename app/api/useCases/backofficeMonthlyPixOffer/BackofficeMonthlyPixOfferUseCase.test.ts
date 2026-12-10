import { describe, expect, it, mock } from "bun:test"
import type {
  IBackofficeMonthlyPixOfferRepository,
  MonthlyPixOfferMasterRecord,
} from "@/app/api/infra/data/repositories/backofficeMonthlyPixOffer/IBackofficeMonthlyPixOfferRepository"
import { BackofficeMonthlyPixOfferUseCase } from "./BackofficeMonthlyPixOfferUseCase"

const masterA: MonthlyPixOfferMasterRecord = {
  profileId: "master-1",
  fullName: "Maria Silva",
  email: "maria@corretora.com.br",
  hasMonthlyPixOffer: true,
  teams: [
    { id: "team-1", name: "Corretora Silva" },
    { id: "team-2", name: "Silva Filial" },
  ],
}

const masterB: MonthlyPixOfferMasterRecord = {
  profileId: "master-2",
  fullName: "João Souza",
  email: "joao@corretora.com.br",
  hasMonthlyPixOffer: false,
  teams: [{ id: "team-3", name: "Souza Seguros" }],
}

function makeRepository(overrides?: Partial<IBackofficeMonthlyPixOfferRepository>): IBackofficeMonthlyPixOfferRepository {
  return {
    listMasters: mock(async () => [masterA, masterB]),
    setMonthlyPixOffer: mock(async (profileId, enabled) => {
      if (profileId === "master-2") return { ...masterB, hasMonthlyPixOffer: enabled }
      return null
    }),
    ...overrides,
  }
}

describe("BackofficeMonthlyPixOfferUseCase", () => {
  it("lista masters e seus times", async () => {
    const useCase = new BackofficeMonthlyPixOfferUseCase(makeRepository())
    const output = await useCase.list()

    expect(output.isValid).toBe(true)
    expect(output.result).toEqual({ masters: [masterA, masterB] })
  })

  it("retorna erro descritivo quando a listagem falha", async () => {
    const useCase = new BackofficeMonthlyPixOfferUseCase(
      makeRepository({
        listMasters: mock(async () => {
          throw new Error("db offline")
        }),
      }),
    )

    const output = await useCase.list()
    expect(output.isValid).toBe(false)
    expect(output.errorMessages).toEqual(["Não foi possível carregar os masters"])
  })

  it("habilita e desabilita a oferta mensal PIX para um master existente", async () => {
    const useCase = new BackofficeMonthlyPixOfferUseCase(makeRepository())

    const enabledOutput = await useCase.setEnabled({ profileId: "master-2", enabled: true })
    expect(enabledOutput.isValid).toBe(true)
    expect(enabledOutput.result).toEqual({ ...masterB, hasMonthlyPixOffer: true })
    expect(enabledOutput.successMessages).toContain("Plano mensal PIX liberado para o master")

    const disabledOutput = await useCase.setEnabled({ profileId: "master-2", enabled: false })
    expect(disabledOutput.isValid).toBe(true)
    expect(disabledOutput.result).toEqual({ ...masterB, hasMonthlyPixOffer: false })
  })

  it("rejeita profileId vazio ou master inexistente", async () => {
    const useCase = new BackofficeMonthlyPixOfferUseCase(makeRepository())

    const blankOutput = await useCase.setEnabled({ profileId: "   ", enabled: true })
    expect(blankOutput.isValid).toBe(false)
    expect(blankOutput.errorMessages).toEqual(["Selecione um master válido"])

    const missingOutput = await useCase.setEnabled({ profileId: "nao-existe", enabled: true })
    expect(missingOutput.isValid).toBe(false)
    expect(missingOutput.errorMessages).toEqual(["Master não encontrado"])
  })
})
