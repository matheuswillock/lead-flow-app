import { describe, expect, it, mock } from "bun:test"
import { Output } from "@/lib/output"
import type { TeamAccessInput } from "@/lib/teams/team-access"
import { ManageDirectoryUserUseCase } from "./ManageDirectoryUserUseCase"
import { buildDirectory, buildMembershipRecorder, masterActor, person, RENEWALS, SALES, salesManagerActor } from "./directoryTestKit"

function access(teamId: string, overrides: Partial<TeamAccessInput> = {}): TeamAccessInput {
  return { teamId, role: "operator", functions: ["SDR"], permissions: [], ...overrides }
}

const larissa = { name: "larissa Souza", email: "larissa@horizonte.example", phone: "11900000000" }

function build(options: Parameters<typeof buildDirectory>[0] = {}) {
  const { repository, scope } = buildDirectory(options)
  const recorder = buildMembershipRecorder()
  const createAccountUser = mock(async (_params: unknown) => ({ output: new Output(true, ["Usuário criado com sucesso"], [], {}), status: 200 }))
  const updateProfileById = mock(async (_id: string, _data: unknown) => ({ id: "ok" }))
  const useCase = new ManageDirectoryUserUseCase({
    scope,
    directory: repository,
    profiles: { updateProfileById } as never,
    memberships: recorder.service,
    accountUsers: { createAccountUser },
  })
  return { useCase, repository, recorder, createAccountUser, updateProfileById }
}

describe("ManageDirectoryUserUseCase — criar", () => {
  it("cria no time escolhido, não no time ativo", async () => {
    const { useCase, createAccountUser } = build()
    const { data } = await useCase.create({ actor: masterActor, person: larissa, access: access(RENEWALS) })
    expect(createAccountUser.mock.calls[0][0]).toMatchObject({ ctx: { teamId: RENEWALS } })
    expect(data).toEqual({ status: "created", checkoutPath: null })
  })

  it("sem vaga: o master recebe o caminho do pagamento; o manager não", async () => {
    const { useCase, createAccountUser } = build()
    createAccountUser.mockResolvedValue({ output: new Output(true, ["Pendente"], [], { pendingActionId: "p1", totalCharge: 99 }), status: 202 })
    const forMaster = await useCase.create({ actor: masterActor, person: larissa, access: access(SALES) })
    const forManager = await useCase.create({ actor: salesManagerActor, person: larissa, access: access(SALES) })
    expect(forMaster.data).toEqual({ status: "pending_payment", checkoutPath: "/addon-checkout/p1" })
    expect(forManager.data).toEqual({ status: "pending_payment", checkoutPath: null })
    expect(JSON.stringify(forManager.output)).not.toContain("99")
  })

  it("manager não cria em time que não gerencia nem concede permissões", async () => {
    const { useCase, createAccountUser } = build()
    const otherTeam = await useCase.create({ actor: salesManagerActor, person: larissa, access: access(RENEWALS) })
    const withPermission = await useCase.create({
      actor: salesManagerActor,
      person: larissa,
      access: access(SALES, { role: "manager", permissions: ["canCreateAccountUsers"] }),
    })
    expect([otherTeam.status, withPermission.status]).toEqual([403, 403])
    expect(createAccountUser).not.toHaveBeenCalled()
  })
})

describe("ManageDirectoryUserUseCase — editar", () => {
  it("mantém um nível diferente em cada time", async () => {
    const { useCase, recorder } = build()
    await useCase.update({
      actor: masterActor,
      userId: "larissa",
      person: larissa,
      memberships: [access(SALES, { role: "manager" }), access(RENEWALS)],
    })
    expect(recorder.calls).toEqual([`save larissa ${SALES} manager`, `save larissa ${RENEWALS} operator`])
  })

  it("troca de time: entra no novo antes de sair do antigo", async () => {
    const { useCase, recorder } = build()
    await useCase.update({ actor: masterActor, userId: "carla", memberships: [access(SALES)] })
    expect(recorder.calls).toEqual([`save carla ${SALES} operator`, `remove carla ${RENEWALS}`])
  })

  it("manager não tira a pessoa do time que ele não vê", async () => {
    const { useCase, recorder } = build()
    const { status } = await useCase.update({ actor: salesManagerActor, userId: "larissa", memberships: [] })
    expect(status).toBe(200)
    expect(recorder.calls).toEqual([`remove larissa ${SALES}`])
  })

  it("não deixa a pessoa sem nenhum time", async () => {
    const { useCase, recorder } = build()
    const { status } = await useCase.update({ actor: masterActor, userId: "carla", memberships: [] })
    expect(status).toBe(400)
    expect(recorder.calls).toEqual([])
  })

  it("manager salva quem já tem permissão, mas não concede nem retira", async () => {
    const { useCase } = build()
    const send = (permissions: TeamAccessInput["permissions"]) =>
      useCase.update({
        actor: salesManagerActor,
        userId: "gabriel",
        memberships: [access(SALES, { role: "backoffice", permissions })],
      })
    expect((await send(["canTransferAccountLeads"])).status).toBe(200)
    expect((await send([])).status).toBe(403)
    expect((await send(["canTransferAccountLeads", "canViewAllTeams"])).status).toBe(403)
  })

  it("não altera master, a própria pessoa nem a equipe Corretor Studio", async () => {
    const staff = build({
      people: [person("bruno"), person("larissa", { email: "ajuda@corretorstudio.com.br" })],
    })
    const statuses = await Promise.all(
      ["master", "bruno", "larissa"].map(
        async (userId) => (await staff.useCase.update({ actor: salesManagerActor, userId, memberships: [access(SALES)] })).status
      )
    )
    expect(statuses).toEqual([403, 403, 403])
    expect(staff.recorder.calls).toEqual([])
  })

  it("quem não está nos times do gestor não é encontrado", async () => {
    const { useCase } = build()
    const { status } = await useCase.update({ actor: salesManagerActor, userId: "carla", memberships: [access(SALES)] })
    expect(status).toBe(404)
  })

  it("e-mail em uso barra tudo antes de mudar o acesso", async () => {
    const { useCase, repository, recorder, updateProfileById } = build()
    repository.isEmailTakenByAnother.mockResolvedValue(true)
    const { status, output } = await useCase.update({
      actor: masterActor,
      userId: "larissa",
      person: { ...larissa, email: "carla@horizonte.example" },
      memberships: [access(SALES)],
    })
    expect(status).toBe(409)
    expect(output.errorMessages).toEqual(["Este e-mail já está em uso."])
    expect(updateProfileById).not.toHaveBeenCalled()
    expect(recorder.calls).toEqual([])
  })

  it("não muda os dados de quem tem cadastro em outra conta", async () => {
    const { useCase, updateProfileById } = build({ people: [person("larissa", { ownerAccountId: "outra" })] })
    const { status } = await useCase.update({
      actor: masterActor,
      userId: "larissa",
      person: { ...larissa, name: "Outro Nome" },
      memberships: [access(SALES)],
    })
    expect(status).toBe(403)
    expect(updateProfileById).not.toHaveBeenCalled()
  })
})

describe("ManageDirectoryUserUseCase — remover", () => {
  it("master remove de todos os times; manager só do time dele", async () => {
    const asMaster = build()
    const asManager = build()
    await asMaster.useCase.remove({ actor: masterActor, userId: "larissa" })
    await asManager.useCase.remove({ actor: salesManagerActor, userId: "larissa" })
    expect(asMaster.recorder.calls).toEqual([`remove larissa ${SALES}`, `remove larissa ${RENEWALS}`])
    expect(asManager.recorder.calls).toEqual([`remove larissa ${SALES}`])
  })
})
