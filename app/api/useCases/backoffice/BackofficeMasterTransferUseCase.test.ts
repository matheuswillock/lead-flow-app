import { describe, expect, it, mock } from "bun:test"
import {
  BackofficeMasterTransferUseCase,
  CANDIDATE_NOT_FOUND,
  MASTER_NOT_FOUND,
  emailConfirms,
  resolveTransferBlock,
  type MasterTransferPreview,
  type MasterTransferResult,
} from "./BackofficeMasterTransferUseCase"
import {
  isEmptySubscriptionShell,
  type IBackofficeMasterTransferRepository,
  type MasterTransferContext,
} from "@/app/api/infra/data/repositories/backoffice/MasterTransferRepository/BackofficeMasterTransferRepository"

const actor = { profileId: "backoffice-1", backofficeEmail: "ops@corretorstudio.com.br" }

function makeContext(overrides: Partial<MasterTransferContext> = {}): MasterTransferContext {
  return {
    currentMaster: {
      id: "master-1",
      email: "bianca@corretora.com.br",
      fullName: "Bianca",
      supabaseId: "sb-master-1",
      isMaster: true,
      deletedAt: null,
    },
    candidate: {
      id: "member-1",
      email: "rafael@corretora.com.br",
      fullName: "Rafael",
      supabaseId: "sb-member-1",
      isMaster: false,
      deletedAt: null,
    },
    candidateIsAccountMember: true,
    candidateOwnsAccount: false,
    teamIds: ["team-1"],
    activeTeamCount: 1,
    leadCount: 88,
    operatorCount: 2,
    subscriptionStatus: "past_due",
    userTypeSlug: "member_pro",
    featureGrantCount: 1,
    ...overrides,
  }
}

function makeUseCase(context: MasterTransferContext = makeContext()) {
  const transferAccount = mock(async () => {})
  const repository: IBackofficeMasterTransferRepository = {
    findTransferContext: mock(async () => context),
    transferAccount,
  }
  return { useCase: new BackofficeMasterTransferUseCase(repository), transferAccount }
}

describe("resolveTransferBlock", () => {
  it("libera a troca para membro da conta com login e sem conta própria", () => {
    expect(resolveTransferBlock(makeContext())).toBeNull()
  })

  it("bloqueia quando o perfil atual não é master", () => {
    const context = makeContext()
    expect(resolveTransferBlock({ ...context, currentMaster: { ...context.currentMaster!, isMaster: false } })).toBe(
      MASTER_NOT_FOUND,
    )
  })

  it("bloqueia membro excluído, sem login, fora da conta ou dono de outra conta", () => {
    const context = makeContext()
    expect(resolveTransferBlock({ ...context, candidate: { ...context.candidate!, deletedAt: new Date() } })).toBe(
      CANDIDATE_NOT_FOUND,
    )
    expect(resolveTransferBlock({ ...context, candidate: { ...context.candidate!, supabaseId: null } })).toContain(
      "login criado",
    )
    expect(resolveTransferBlock(makeContext({ candidateIsAccountMember: false }))).toContain("não pertence")
    expect(resolveTransferBlock(makeContext({ candidateOwnsAccount: true }))).toContain("outra conta")
  })

  it("bloqueia trocar o master por ele mesmo", () => {
    const context = makeContext()
    expect(resolveTransferBlock({ ...context, candidate: { ...context.currentMaster! } })).toContain("já é o master")
  })
})

describe("emailConfirms", () => {
  it("ignora maiúsculas e espaços nas pontas", () => {
    expect(emailConfirms("  Rafael@Corretora.com.br ", "rafael@corretora.com.br")).toBe(true)
    expect(emailConfirms("rafael@outra.com.br", "rafael@corretora.com.br")).toBe(false)
  })
})

describe("isEmptySubscriptionShell", () => {
  const shell = { id: "sub-1", subscriptionStatus: null, asaasSubscriptionId: null, provider: null, adhesionId: null, productId: null }

  it("aceita descartar só a linha sem conteúdo e sem histórico", () => {
    expect(isEmptySubscriptionShell(shell, 0)).toBe(true)
    expect(isEmptySubscriptionShell(shell, 1)).toBe(false)
    expect(isEmptySubscriptionShell({ ...shell, subscriptionStatus: "active" }, 0)).toBe(false)
    expect(isEmptySubscriptionShell({ ...shell, provider: "OUTRO_PSP" }, 0)).toBe(false)
  })
})

describe("BackofficeMasterTransferUseCase", () => {
  it("monta a prévia com o motivo do bloqueio sem falhar a requisição", async () => {
    const { useCase } = makeUseCase(makeContext({ candidateOwnsAccount: true }))
    const output = await useCase.preview({ masterId: "master-1", newMasterId: "member-1" })

    expect(output.isValid).toBe(true)
    const preview = output.result as MasterTransferPreview
    expect(preview.from).toEqual({ id: "master-1", name: "Bianca", email: "bianca@corretora.com.br" })
    expect(preview.to.email).toBe("rafael@corretora.com.br")
    expect(preview.leadCount).toBe(88)
    expect(preview.blockedReason).toContain("outra conta")
  })

  it("devolve erro na prévia quando o master não existe", async () => {
    const { useCase } = makeUseCase(makeContext({ currentMaster: null }))
    const output = await useCase.preview({ masterId: "master-1", newMasterId: "member-1" })
    expect(output.isValid).toBe(false)
    expect(output.errorMessages).toEqual([MASTER_NOT_FOUND])
  })

  it("troca o master quando o e-mail confere", async () => {
    const { useCase, transferAccount } = makeUseCase()
    const output = await useCase.execute({
      masterId: "master-1",
      newMasterId: "member-1",
      confirmEmail: "RAFAEL@corretora.com.br",
      actor,
    })

    expect(output.isValid).toBe(true)
    expect(transferAccount).toHaveBeenCalledWith("master-1", "member-1", {
      actorProfileId: actor.profileId,
      source: "backoffice",
    })
    const result = output.result as MasterTransferResult
    expect(result).toEqual({
      newMasterId: "member-1",
      previousMasterId: "master-1",
      teamIds: ["team-1"],
      supabaseIds: ["sb-master-1", "sb-member-1"],
    })
  })

  it("não troca quando o e-mail digitado não confere", async () => {
    const { useCase, transferAccount } = makeUseCase()
    const output = await useCase.execute({
      masterId: "master-1",
      newMasterId: "member-1",
      confirmEmail: "bianca@corretora.com.br",
      actor,
    })

    expect(output.isValid).toBe(false)
    expect(output.errorMessages[0]).toContain("não confere")
    expect(transferAccount).not.toHaveBeenCalled()
  })

  it("não troca quando uma regra bloqueia", async () => {
    const { useCase, transferAccount } = makeUseCase(makeContext({ candidateIsAccountMember: false }))
    const output = await useCase.execute({
      masterId: "master-1",
      newMasterId: "member-1",
      confirmEmail: "rafael@corretora.com.br",
      actor,
    })

    expect(output.isValid).toBe(false)
    expect(transferAccount).not.toHaveBeenCalled()
  })

  it("devolve erro amigável quando a transação falha", async () => {
    const { useCase, transferAccount } = makeUseCase()
    transferAccount.mockImplementation(async () => {
      throw new Error("O novo master já tem uma assinatura própria")
    })
    const output = await useCase.execute({
      masterId: "master-1",
      newMasterId: "member-1",
      confirmEmail: "rafael@corretora.com.br",
      actor,
    })

    expect(output.isValid).toBe(false)
    expect(output.errorMessages).toEqual(["Erro ao trocar o master da conta"])
  })
})
