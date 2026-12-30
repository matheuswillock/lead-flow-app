import { describe, expect, it, mock } from "bun:test"
import type { DirectoryPendingPayment } from "@/app/api/infra/data/repositories/teamDirectory/ITeamDirectoryRepository"
import { GetTeamDirectoryUseCase } from "./GetTeamDirectoryUseCase"
import { ACCOUNT, buildDirectory, masterActor, membership, person, RENEWALS, SALES, salesManagerActor } from "./directoryTestKit"

const now = new Date("2026-12-29T12:00:00Z")

function payment(overrides: Partial<DirectoryPendingPayment>): DirectoryPendingPayment {
  return {
    id: "pay-1",
    kind: "user",
    name: "Rodrigo Leal",
    email: "rodrigo@horizonte.example",
    teamId: SALES,
    monthlyPrice: 19.9,
    hasFailed: false,
    requestedByProfileId: null,
    createdAt: now,
    hasCheckout: true,
    ...overrides,
  }
}

function request(id: string, email: string, teamId = SALES) {
  return { id, teamId, fullName: "Aline Barros", email, phone: "11900000010", createdAt: now }
}

function build(options: Parameters<typeof buildDirectory>[0] = {}) {
  const { repository, scope } = buildDirectory(options)
  const registration = {
    findActiveLinks: mock(async () => [
      { id: "link-1", token: "abc", teamId: SALES, expiresAt: now, receivedCount: 2 },
      { id: "link-2", token: "def", teamId: RENEWALS, expiresAt: now, receivedCount: 0 },
    ]),
    findPendingRequests: mock(async () => [request("r1", "aline@x.example"), request("r2", "tiago@x.example", RENEWALS)]),
    findEmailUsage: mock(async (_emails: string[]) => [] as Array<{ email: string; profileId: string | null; ownerAccountId: string | null }>),
  }
  const seats = {
    hasUnlimitedUsers: false,
    hasPermanentSubscription: false,
    usedUserSlots: 5,
    totalUserSlots: 7,
    availableExtraUsers: 2,
    availableExtraTeams: 0,
  }
  const useCase = new GetTeamDirectoryUseCase({
    scope,
    directory: repository,
    registration,
    accessHistory: { listLatestAccessEmails: mock(async () => new Map()) },
    getSeatSummary: async () => seats,
    prices: { extraUser: 19.9, extraTeam: 29.9 },
    findLastSignIns: async () => new Map([["larissa", "2026-12-28T10:00:00Z"]]),
  })
  return { useCase, repository, registration, seats }
}

describe("GetTeamDirectoryUseCase", () => {
  it("master vê todos os times, usuários, pedidos e preços", async () => {
    const { data } = await build().useCase.execute(masterActor)

    expect(data?.teams.map((team) => team.id)).toEqual([SALES, RENEWALS])
    expect(data?.users.map((user) => user.id)).toEqual([ACCOUNT, "bruno", "larissa", "gabriel", "carla"])
    expect(data?.requests).toHaveLength(2)
    expect(data?.seats).toEqual({ used: 5, total: 7, free: 2, hasFreeTeam: false, userMonthlyPrice: 19.9, teamMonthlyPrice: 29.9 })
  })

  it("time sem cor nem ícone válidos usa o padrão em vez de quebrar", async () => {
    const { data } = await build().useCase.execute(masterActor)
    expect(data?.teams[1]).toMatchObject({ color: "orange", icon: "briefcase" })
  })

  it("manager só vê o time que gerencia e sabe que a pessoa tem outro time", async () => {
    const { data } = await build().useCase.execute(salesManagerActor)

    expect(data?.teams.map((team) => team.id)).toEqual([SALES])
    expect(data?.users.map((user) => user.id)).not.toContain("carla")
    const larissa = data?.users.find((user) => user.id === "larissa")
    expect(larissa?.memberships.map((item) => item.teamId)).toEqual([SALES])
    expect(larissa?.hiddenTeamsCount).toBe(1)
    expect(data?.requests.map((item) => item.id)).toEqual(["r1"])
    expect(data?.links.map((item) => item.id)).toEqual(["link-1"])
  })

  it("manager nunca recebe preço nem caminho de pagamento", async () => {
    const { useCase, repository } = build()
    repository.findPendingPayments.mockResolvedValue([
      payment({}),
      payment({ id: "pay-2", kind: "team", teamId: null, requestedByProfileId: "bruno" }),
      payment({ id: "pay-3", teamId: RENEWALS }),
    ] as never)
    const { data } = await useCase.execute(salesManagerActor)

    expect(data?.payments.map((item) => item.id)).toEqual(["pay-1", "pay-2"])
    expect(data?.payments.every((item) => item.monthlyPrice === null && item.checkoutPath === null)).toBe(true)
    expect(data?.seats).toMatchObject({ userMonthlyPrice: null, teamMonthlyPrice: null })
  })

  it("trava master, a própria pessoa e a equipe Corretor Studio", async () => {
    const { data } = await build({
      memberships: [
        membership({ teamId: SALES, profileId: ACCOUNT, role: "manager" }),
        membership({ teamId: SALES, profileId: "bruno", role: "manager", canCreateAccountUsers: true }),
        membership({ teamId: SALES, profileId: "suporte" }),
        membership({ teamId: SALES, profileId: "larissa" }),
      ],
      people: [ACCOUNT, "bruno", "larissa"].map((id) => person(id)).concat(person("suporte", { email: "suporte@corretorstudio.com.br" })),
    }).useCase.execute(salesManagerActor)

    expect(data?.users.filter((user) => !user.isLocked).map((user) => user.id)).toEqual(["larissa"])
  })

  it("explica ao gestor por que um pedido não pode ser aprovado", async () => {
    const { useCase, registration } = build()
    registration.findPendingRequests.mockResolvedValue([
      request("member", "larissa@horizonte.example"),
      request("former", "antigo@x.example"),
      request("payment", "rodrigo@x.example"),
      request("other", "fora@x.example"),
      request("new", "novo@x.example"),
    ])
    registration.findEmailUsage.mockResolvedValue([
      { email: "larissa@horizonte.example", profileId: "larissa", ownerAccountId: ACCOUNT },
      { email: "antigo@x.example", profileId: "antigo", ownerAccountId: ACCOUNT },
      { email: "rodrigo@x.example", profileId: null, ownerAccountId: ACCOUNT },
      { email: "fora@x.example", profileId: "fora", ownerAccountId: "outra-conta" },
    ])
    const { data } = await useCase.execute(masterActor)
    expect(data?.requests.map((item) => item.conflict)).toEqual(["member", "former_member", "awaiting_payment", "other", null])
  })

  it("esconde da conta associada quem é da conta patrocinadora", async () => {
    const { useCase, repository } = build()
    repository.findAccount.mockResolvedValue({ id: ACCOUNT, name: "Associada", sponsorMasterId: "gabriel" })
    const { data } = await useCase.execute(masterActor)
    expect(data?.users.map((user) => user.id)).not.toContain("gabriel")
    expect(data?.teams[0].memberCount).toBe(3)
  })

  it("plano sem limite não inventa número de vagas", async () => {
    const { useCase, seats } = build()
    seats.hasUnlimitedUsers = true
    const { data } = await useCase.execute(masterActor)
    expect(data?.seats).toMatchObject({ total: null, free: null })
  })

  it("operator não abre a tela", async () => {
    const { useCase } = build()
    const { status } = await useCase.execute({ ...salesManagerActor, profileId: "carla", canCreateAccountUsers: false })
    expect(status).toBe(403)
  })

  it("backoffice e manager sem delegação não abrem a tela nem o resumo de acesso", async () => {
    for (const role of ["backoffice", "manager"] as const) {
      const { useCase } = build({ memberships: [membership({ teamId: SALES, profileId: "bruno", role })] })
      const actor = { ...salesManagerActor, canCreateAccountUsers: false, canManageAccountTeams: false }
      expect((await useCase.execute(actor)).status).toBe(403)
      expect((await useCase.getAccessSummary(actor)).status).toBe(403)
    }
  })

  it("delegação em um time não abre outro em que a pessoa é manager sem delegação", async () => {
    const { useCase } = build({
      memberships: [
        membership({ teamId: SALES, profileId: "bruno", role: "manager", canCreateAccountUsers: true }),
        membership({ teamId: RENEWALS, profileId: "bruno", role: "manager" }),
        membership({ teamId: RENEWALS, profileId: "carla" }),
      ],
    })
    const { data } = await useCase.execute(salesManagerActor)
    expect(data?.teams.map((team) => team.id)).toEqual([SALES])
    expect(data?.users.some((user) => user.id === "carla")).toBe(false)
  })

  it("resumo de acesso traz só quem o gestor vê", async () => {
    const { data } = await build().useCase.getAccessSummary(salesManagerActor)
    expect(data?.map((item) => item.profileId)).toEqual([ACCOUNT, "bruno", "larissa", "gabriel"])
    expect(data?.find((item) => item.profileId === "larissa")?.lastSignInAt).toBe("2026-12-28T10:00:00Z")
  })
})
