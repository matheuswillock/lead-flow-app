import { describe, expect, it, mock } from "bun:test"
import { UpdateDirectoryTeamUseCase } from "./UpdateDirectoryTeamUseCase"
import { ACCOUNT, buildDirectory, buildMembershipRecorder, masterActor, RENEWALS, SALES, salesManagerActor } from "./directoryTestKit"

function build() {
  const { repository, scope } = buildDirectory()
  const recorder = buildMembershipRecorder()
  const logAudit = mock(async () => {})
  const useCase = new UpdateDirectoryTeamUseCase({ scope, directory: repository, memberships: recorder.service, audit: { logAudit } })
  return { useCase, repository, recorder, logAudit }
}

const appearance = { name: "Comercial", color: "green", icon: "trophy" } as const

describe("UpdateDirectoryTeamUseCase", () => {
  it("salva nome, cor e ícone sem tocar nos membros quando eles não vêm", async () => {
    const { useCase, repository, recorder, logAudit } = build()
    const { status } = await useCase.execute({ actor: masterActor, teamId: SALES, ...appearance })
    expect(status).toBe(200)
    expect(repository.updateTeamAppearance).toHaveBeenCalledWith({ teamId: SALES, ...appearance })
    expect(logAudit).toHaveBeenCalledTimes(1)
    expect(recorder.calls).toEqual([])
  })

  it("quem entra pelo time traz as funções que já exerce; o master do time fica como está", async () => {
    const { useCase, recorder } = build()
    await useCase.execute({
      actor: masterActor,
      teamId: SALES,
      ...appearance,
      members: ["bruno", "larissa", "carla"].map((profileId) => ({ profileId, role: "operator" as const })).concat({ profileId: "gabriel", role: "operator" }),
    })
    const entries = recorder.service.save.mock.calls.map(([input]) => input)
    expect(entries.find((entry) => entry.profileId === "carla")?.access.functions).toEqual(["SDR"])
    expect(entries.find((entry) => entry.profileId === "gabriel")?.access.permissions).toEqual([])
    expect(recorder.calls.some((call) => call.includes(ACCOUNT))).toBe(false)
  })

  it("não deixa alguém sem time ao desmarcar", async () => {
    const { useCase, repository, recorder } = build()
    const { status } = await useCase.execute({ actor: masterActor, teamId: RENEWALS, ...appearance, members: [] })
    expect(status).toBe(400)
    expect(repository.updateTeamAppearance).not.toHaveBeenCalled()
    expect(recorder.calls).toEqual([])
  })

  it("manager não edita time alheio nem inclui quem não vê", async () => {
    const { useCase, recorder } = build()
    const otherTeam = await useCase.execute({ actor: salesManagerActor, teamId: RENEWALS, ...appearance })
    const unknownMember = await useCase.execute({
      actor: salesManagerActor,
      teamId: SALES,
      ...appearance,
      members: [{ profileId: "carla", role: "operator" }],
    })
    expect([otherTeam.status, unknownMember.status]).toEqual([403, 403])
    expect(recorder.calls).toEqual([])
  })
})
