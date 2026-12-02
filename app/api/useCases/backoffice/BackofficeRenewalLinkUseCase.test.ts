import { describe, expect, it, mock } from "bun:test"
import {
  BackofficeRenewalLinkUseCase,
  type IBackofficeRenewalEmailSender,
} from "./BackofficeRenewalLinkUseCase"
import type {
  BackofficeMasterRenewalTarget,
  IBackofficeRenewalLinkRepository,
} from "@/app/api/infra/data/repositories/backoffice/RenewalLinkRepository/BackofficeRenewalLinkRepository"

const masterBase: BackofficeMasterRenewalTarget = {
  id: "master-1",
  email: "master@corretora.com.br",
  fullName: "Maria Master",
  supabaseId: "sb-master-1",
  isMaster: true,
  hasPermanentSubscription: false,
}

function makeUseCase(
  master: BackofficeMasterRenewalTarget | null = masterBase,
  emailResult: { success: boolean; error?: string } = { success: true },
) {
  const repository: IBackofficeRenewalLinkRepository = {
    findMasterById: mock(async () => master),
  }
  const sendRenewalLinkEmail = mock(async () => emailResult)
  const emailSender: IBackofficeRenewalEmailSender = { sendRenewalLinkEmail }
  const useCase = new BackofficeRenewalLinkUseCase(
    repository,
    emailSender,
    () => "https://app.corretor.studio",
  )
  return { useCase, sendRenewalLinkEmail }
}

describe("BackofficeRenewalLinkUseCase", () => {
  it("gera o link de renovação sem disparar e-mail quando deliver=link", async () => {
    const { useCase, sendRenewalLinkEmail } = makeUseCase()

    const output = await useCase.execute({ masterId: "master-1", deliver: "link" })

    expect(output.isValid).toBe(true)
    expect(output.result).toEqual({
      renewalUrl: "https://app.corretor.studio/pagamento/sb-master-1",
      email: "master@corretora.com.br",
    })
    expect(sendRenewalLinkEmail).not.toHaveBeenCalled()
  })

  it("envia o link de renovação por e-mail para o master quando deliver=email", async () => {
    const { useCase, sendRenewalLinkEmail } = makeUseCase()

    const output = await useCase.execute({ masterId: "master-1", deliver: "email" })

    expect(output.isValid).toBe(true)
    expect(sendRenewalLinkEmail).toHaveBeenCalledWith({
      userName: "Maria Master",
      userEmail: "master@corretora.com.br",
      renewalUrl: "https://app.corretor.studio/pagamento/sb-master-1",
    })
  })

  it("rejeita quando usuário não é master, é vitalício ou não tem supabaseId", async () => {
    const nonMaster = await makeUseCase({ ...masterBase, isMaster: false }).useCase.execute({
      masterId: "master-1",
      deliver: "link",
    })
    expect(nonMaster.isValid).toBe(false)

    const lifetime = await makeUseCase({ ...masterBase, hasPermanentSubscription: true }).useCase.execute({
      masterId: "master-1",
      deliver: "email",
    })
    expect(lifetime.isValid).toBe(false)

    const noAuth = await makeUseCase({ ...masterBase, supabaseId: null }).useCase.execute({
      masterId: "master-1",
      deliver: "link",
    })
    expect(noAuth.isValid).toBe(false)
  })

  it("propaga erro quando o envio de e-mail falha", async () => {
    const { useCase } = makeUseCase(masterBase, { success: false, error: "SMTP indisponível" })

    const output = await useCase.execute({ masterId: "master-1", deliver: "email" })

    expect(output.isValid).toBe(false)
    expect(output.errorMessages).toContain("SMTP indisponível")
  })
})
