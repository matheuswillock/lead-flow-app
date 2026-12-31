import { describe, expect, it, mock } from "bun:test"
import type { DirectoryPendingPayment } from "@/app/api/infra/data/repositories/teamDirectory/ITeamDirectoryRepository"
import { CancelDirectoryPaymentUseCase } from "./CancelDirectoryPaymentUseCase"
import { ACCOUNT, buildDirectory, masterActor, SALES, salesManagerActor } from "./directoryTestKit"

function build(payments: Array<Partial<DirectoryPendingPayment>>) {
  const directory = {
    findPendingPayments: mock(async () => payments as DirectoryPendingPayment[]),
    cancelPendingPayment: mock(async () => true),
  }
  return { directory, useCase: new CancelDirectoryPaymentUseCase({ scope: buildDirectory().scope, directory }) }
}

describe("CancelDirectoryPaymentUseCase", () => {
  it("master cancela uma pendência da própria conta", async () => {
    const { useCase, directory } = build([{ id: "pay", requestedByProfileId: null, teamId: SALES }])
    expect((await useCase.execute({ actor: masterActor, paymentId: "pay" })).status).toBe(200)
    expect(directory.cancelPendingPayment).toHaveBeenCalledWith({ accountId: ACCOUNT, paymentId: "pay" })
  })

  it("não cancela pendência de outra conta, mesmo com o código certo", async () => {
    const { useCase, directory } = build([])
    expect((await useCase.execute({ actor: masterActor, paymentId: "de-outra-conta" })).status).toBe(404)
    expect(directory.cancelPendingPayment).not.toHaveBeenCalled()
  })

  it("manager cancela só o que ele pediu", async () => {
    const { useCase, directory } = build([
      { id: "dele", requestedByProfileId: "bruno", teamId: SALES },
      { id: "do-master", requestedByProfileId: ACCOUNT, teamId: SALES },
    ])
    expect((await useCase.execute({ actor: salesManagerActor, paymentId: "dele" })).status).toBe(200)
    expect((await useCase.execute({ actor: salesManagerActor, paymentId: "do-master" })).status).toBe(404)
    expect(directory.cancelPendingPayment).toHaveBeenCalledTimes(1)
  })

  it("avisa quando o pagamento foi concluído no meio do caminho", async () => {
    const { useCase, directory } = build([{ id: "pay" }])
    directory.cancelPendingPayment.mockResolvedValue(false)
    expect((await useCase.execute({ actor: masterActor, paymentId: "pay" })).status).toBe(409)
  })
})
