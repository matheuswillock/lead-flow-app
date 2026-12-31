import { describe, expect, it, mock } from "bun:test"
import { Output } from "@/lib/output"
import { buildDirectory, masterActor, RENEWALS, SALES, salesManagerActor } from "@/app/api/useCases/teamDirectory/directoryTestKit"
import type { PublicRegistrationLinkRecord } from "@/app/api/infra/data/repositories/teamRegistration/ITeamRegistrationRepository"
import { MAX_PENDING_REQUESTS_PER_LINK, personDataSchema } from "@/lib/teams/team-registration"
import { ManageTeamRegistrationUseCase } from "./ManageTeamRegistrationUseCase"
import { PublicTeamRegistrationUseCase } from "./PublicTeamRegistrationUseCase"

const HOUR = 3_600_000
const aline = { name: "Aline Barros", email: "aline@x.example", phone: "11900000010" }

function buildRepository() {
  return {
    createLink: mock(async (params: { token: string; teamId: string; expiresAt: Date }) => ({ id: "link", receivedCount: 0, ...params })),
    findActiveLinks: mock(async () => []),
    findLinkTeamId: mock(async (): Promise<string | null> => SALES),
    cancelLink: mock(async () => {}),
    findPublicLink: mock(
      async (): Promise<PublicRegistrationLinkRecord | null> => ({
        id: "link",
        accountId: "master",
        accountName: "Corretora Horizonte",
        teamId: SALES,
        expiresAt: new Date(Date.now() + HOUR),
        canceledAt: null,
      })
    ),
    countPendingRequests: mock(async () => 0),
    createRequest: mock(async (_params: unknown) => {}),
    findPendingRequests: mock(async () => []),
    findPendingRequest: mock(async () => ({ id: "req", teamId: SALES, fullName: aline.name, email: aline.email, phone: aline.phone, createdAt: new Date() })),
    reviewRequest: mock(async (_params: unknown) => true),
    reopenRequest: mock(async () => {}),
    findEmailUsage: mock(async () => []),
  }
}

function buildManage() {
  const registration = buildRepository()
  const create = mock(async (_input: unknown) => ({
    output: new Output(true, [], [], null),
    status: 200,
    data: { status: "created" as const, checkoutPath: null },
    changedTeamIds: [],
  }))
  const useCase = new ManageTeamRegistrationUseCase({
    scope: buildDirectory().scope,
    registration,
    users: { create },
    generateToken: () => "token-novo",
  })
  return { useCase, registration, create }
}

const access = { teamId: SALES, role: "operator" as const, functions: [], permissions: [] }

describe("Autocadastro — funcionário", () => {
  it("preencher o link só cria um pedido, no time do link", async () => {
    const registration = buildRepository()
    const { status, data } = await new PublicTeamRegistrationUseCase(registration).submit("token", aline)
    expect(status).toBe(200)
    expect(data).toBeNull()
    expect(registration.createRequest).toHaveBeenCalledWith({
      linkId: "link", accountId: "master", teamId: SALES, fullName: aline.name, email: aline.email, phone: aline.phone,
    })
  })

  it("link vencido, cancelado ou inexistente não abre nem recebe cadastro", async () => {
    const active = await buildRepository().findPublicLink()
    const cases = [null, { ...active!, expiresAt: new Date(Date.now() - 1) }, { ...active!, canceledAt: new Date() }]
    for (const link of cases) {
      const registration = buildRepository()
      registration.findPublicLink.mockResolvedValue(link)
      const useCase = new PublicTeamRegistrationUseCase(registration)
      expect((await useCase.getLink("token")).status).toBe(404)
      expect((await useCase.submit("token", aline)).status).toBe(404)
      expect(registration.createRequest).not.toHaveBeenCalled()
    }
  })

  it("para de receber quando o link acumula pedidos demais", async () => {
    const registration = buildRepository()
    registration.countPendingRequests.mockResolvedValue(MAX_PENDING_REQUESTS_PER_LINK)
    expect((await new PublicTeamRegistrationUseCase(registration).submit("token", aline)).status).toBe(429)
  })

  it("aceita só nome, telefone e e-mail; nível e permissões são descartados", () => {
    const parsed = personDataSchema.parse({ ...aline, email: " ALINE@X.example ", role: "manager", permissions: ["canViewAllTeams"] })
    expect(parsed).toEqual(aline)
  })
})

describe("Autocadastro — gestor", () => {
  it("gera link de 7 dias só para time que gerencia", async () => {
    const { useCase } = buildManage()
    const { data } = await useCase.createLink(salesManagerActor, SALES)
    expect(data?.path).toBe("/cadastro/token-novo")
    expect(Math.round((new Date(data!.expiresAt).getTime() - Date.now()) / HOUR)).toBe(168)
    expect((await useCase.createLink(salesManagerActor, RENEWALS)).status).toBe(403)
  })

  it("manager não cancela link de outro time", async () => {
    const { useCase, registration } = buildManage()
    registration.findLinkTeamId.mockResolvedValue(RENEWALS)
    expect((await useCase.cancelLink(salesManagerActor, "link")).status).toBe(404)
    expect(registration.cancelLink).not.toHaveBeenCalled()
  })

  it("aprovar cria o usuário com o acesso escolhido pelo gestor", async () => {
    const { useCase, create } = buildManage()
    await useCase.approve({ actor: masterActor, requestId: "req", access })
    expect(create).toHaveBeenCalledWith({ actor: masterActor, person: aline, access })
  })

  it("dois gestores ao mesmo tempo: só o primeiro cria o usuário", async () => {
    const { useCase, registration, create } = buildManage()
    registration.reviewRequest.mockResolvedValue(false)
    expect((await useCase.approve({ actor: masterActor, requestId: "req", access })).status).toBe(409)
    expect(create).not.toHaveBeenCalled()
  })

  it("se a criação falha, o pedido volta para a lista", async () => {
    const refused = buildManage()
    refused.create.mockResolvedValue({ output: new Output(false, [], ["Email já está em uso"], null), status: 409, data: null, changedTeamIds: [] } as never)
    expect((await refused.useCase.approve({ actor: masterActor, requestId: "req", access })).status).toBe(409)
    expect(refused.registration.reopenRequest).toHaveBeenCalledTimes(1)

    const crashed = buildManage()
    crashed.create.mockRejectedValue(new Error("banco fora"))
    await expect(crashed.useCase.approve({ actor: masterActor, requestId: "req", access })).rejects.toThrow("banco fora")
    expect(crashed.registration.reopenRequest).toHaveBeenCalledTimes(1)
  })

  it("manager não decide pedido de outro time", async () => {
    const { useCase, registration } = buildManage()
    registration.findPendingRequest.mockResolvedValue({ id: "req", teamId: RENEWALS, fullName: "X Y", email: "x@x.example", phone: "11900000010", createdAt: new Date() })
    expect((await useCase.reject(salesManagerActor, "req")).status).toBe(404)
    expect((await useCase.approve({ actor: salesManagerActor, requestId: "req", access })).status).toBe(404)
    expect(registration.reviewRequest).not.toHaveBeenCalled()
  })
})
