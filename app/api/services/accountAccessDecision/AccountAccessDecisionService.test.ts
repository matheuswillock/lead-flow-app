import { describe, expect, it } from "bun:test"
import { AccountAccessDecisionService } from "./AccountAccessDecisionService"

describe("AccountAccessDecisionService", () => {
  it.each([
    ["active", false],
    ["trial", false],
    [null, true],
  ])("libera apenas status permitido ou assinatura permanente (%s)", (subscriptionStatus, hasPermanentSubscription) => {
    const decision = new AccountAccessDecisionService().decide({
      billingOwnerId: "owner-1",
      subscriptionStatus,
      hasPermanentSubscription,
      isBanned: false,
    })

    expect(decision).toEqual({ state: "allowed" })
  })

  it.each(["canceled", null])(
    "restringe imediatamente o status %s",
    (subscriptionStatus) => {
      const decision = new AccountAccessDecisionService().decide({
        billingOwnerId: "owner-1",
        subscriptionStatus,
        hasPermanentSubscription: false,
        isBanned: false,
      })

      expect(decision.state).toBe("restricted")
    }
  )

  it("assinatura suspensa vai direto para somente leitura, sem carência (decisão de 01/12)", () => {
    const decision = new AccountAccessDecisionService().decide({
      billingOwnerId: "owner-1",
      subscriptionStatus: "suspended",
      hasPermanentSubscription: false,
      isBanned: false,
    })

    expect(decision).toEqual({ state: "read_only", reason: "suspended" })
  })

  it("conta banida segue pausada mesmo com assinatura suspensa", () => {
    const decision = new AccountAccessDecisionService().decide({
      billingOwnerId: "owner-1",
      subscriptionStatus: "suspended",
      hasPermanentSubscription: false,
      isBanned: true,
    })

    expect(decision).toEqual({ state: "restricted", reason: "banned" })
  })

  it("past_due sem data de vencimento nunca é pausada: carência até o fim do dia 09/12 e depois leitura (virada de 06/12)", () => {
    const service = new AccountAccessDecisionService()
    const account = {
      billingOwnerId: "owner-1",
      subscriptionStatus: "past_due",
      hasPermanentSubscription: false,
      isBanned: false,
    }

    expect(service.decide(account, new Date("2026-12-06T12:00:00.000Z"))).toMatchObject({
      state: "allowed",
      billingGraceUntil: "2026-12-10T03:00:00.000Z",
    })
    expect(service.decide(account, new Date("2026-12-10T03:00:00.000Z"))).toMatchObject({
      state: "read_only",
      reason: "past_due",
    })
  })

  describe("virada da carência (2026-12-06): quem já estava vencido ganha até o fim do dia 09/12", () => {
    const service = new AccountAccessDecisionService()
    const overdueSinceOctober = {
      billingOwnerId: "owner-1",
      subscriptionStatus: "past_due",
      subscriptionNextDueDate: new Date("2026-10-01T12:00:00.000Z"),
      hasPermanentSubscription: false,
      isBanned: false,
    }

    it("vencido há meses, em 06/12: acesso completo com aviso do prazo até o fim do dia 09/12", () => {
      expect(service.decide(overdueSinceOctober, new Date("2026-12-06T15:00:00.000Z"))).toEqual({
        state: "allowed",
        temporaryAccessGranted: true,
        temporaryAccessUntil: "2026-12-10T03:00:00.000Z",
        billingGraceUntil: "2026-12-10T03:00:00.000Z",
      })
    })

    it("no último dia (09/12 23:59 em Brasília) ainda tem acesso; à meia-noite vira somente leitura", () => {
      expect(service.decide(overdueSinceOctober, new Date("2026-12-10T02:59:59.999Z"))).toMatchObject({ state: "allowed" })
      expect(service.decide(overdueSinceOctober, new Date("2026-12-10T03:00:00.000Z"))).toMatchObject({
        state: "read_only",
        reason: "past_due",
      })
    })

    it("vencimento depois da virada segue vencimento + 5 dias", () => {
      const dueLater = { ...overdueSinceOctober, subscriptionNextDueDate: new Date("2026-12-10T12:00:00.000Z") }

      expect(service.decide(dueLater, new Date("2026-12-15T11:00:00.000Z"))).toMatchObject({ state: "allowed" })
      expect(service.decide(dueLater, new Date("2026-12-15T13:00:00.000Z"))).toMatchObject({ state: "read_only" })
    })
  })

  describe("perdeu o Member PRO: mesma carência e depois somente leitura, nunca acesso pausado", () => {
    const service = new AccountAccessDecisionService()
    const lostMemberPro = {
      billingOwnerId: "owner-1",
      subscriptionStatus: null as string | null,
      hasPermanentSubscription: false,
      memberProActive: false,
      memberProBlocked: true,
      memberProAccessExpiresAt: new Date("2026-09-01T12:00:00.000Z"),
      isBanned: false,
    }

    it("expirou antes da virada: carência até o fim do dia 09/12", () => {
      expect(service.decide(lostMemberPro, new Date("2026-12-06T15:00:00.000Z"))).toMatchObject({
        state: "allowed",
        billingGraceUntil: "2026-12-10T03:00:00.000Z",
      })
    })

    it("passada a carência: somente leitura, não restrito", () => {
      expect(service.decide(lostMemberPro, new Date("2026-12-10T03:00:00.000Z"))).toMatchObject({
        state: "read_only",
        reason: "past_due",
      })
    })

    it("expirando depois da virada: 5 dias depois da expiração", () => {
      const expiresLater = { ...lostMemberPro, memberProAccessExpiresAt: new Date("2026-12-20T12:00:00.000Z") }

      expect(service.decide(expiresLater, new Date("2026-12-25T11:00:00.000Z"))).toMatchObject({ state: "allowed" })
      expect(service.decide(expiresLater, new Date("2026-12-25T13:00:00.000Z"))).toMatchObject({ state: "read_only" })
    })

    it("com assinatura paga em dia o Member PRO perdido não tira o acesso", () => {
      expect(
        service.decide(
          { ...lostMemberPro, subscriptionStatus: "active", subscriptionNextDueDate: new Date("2027-01-10T12:00:00.000Z") },
          new Date("2026-12-20T12:00:00.000Z")
        )
      ).toEqual({ state: "allowed" })
    })

    it("o banimento continua acima da carência", () => {
      expect(service.decide({ ...lostMemberPro, isBanned: true }, new Date("2026-12-01T12:00:00.000Z"))).toEqual({
        state: "restricted",
        reason: "banned",
      })
    })

    it("past_due com carência vencida mas Member PRO expirado mais recentemente usa o prazo maior do Member PRO", () => {
      const bothExpiredAccount = {
        ...lostMemberPro,
        subscriptionStatus: "past_due",
        subscriptionNextDueDate: new Date("2026-12-10T12:00:00.000Z"), // carência cobrança até 15/12
        memberProAccessExpiresAt: new Date("2026-12-14T12:00:00.000Z"), // carência Member PRO até 19/12
      }

      // Mesmo com ambas ativas (14/12), já anuncia o prazo maior (19/12)
      expect(service.decide(bothExpiredAccount, new Date("2026-12-14T15:00:00.000Z"))).toMatchObject({
        state: "allowed",
        billingGraceUntil: "2026-12-19T12:00:00.000Z",
      })
      // Vencida a carência da cobrança (16/12), segue liberado até o fim da carência do Member PRO
      expect(service.decide(bothExpiredAccount, new Date("2026-12-16T12:00:00.000Z"))).toMatchObject({
        state: "allowed",
        billingGraceUntil: "2026-12-19T12:00:00.000Z",
      })
      // Passadas as duas carências (20/12), vira somente leitura
      expect(service.decide(bothExpiredAccount, new Date("2026-12-20T12:00:00.000Z"))).toMatchObject({
        state: "read_only",
        reason: "past_due",
        temporaryAccessUntil: "2026-12-19T12:00:00.000Z",
      })
    })
  })

  it("bloqueia status de assinatura desconhecido", () => {
    const decision = new AccountAccessDecisionService().decide({
      billingOwnerId: "owner-1",
      subscriptionStatus: "unexpected",
      hasPermanentSubscription: false,
      isBanned: false,
    })

    expect(decision).toEqual({ state: "restricted", reason: "subscription_unavailable" })
  })
  it("assinatura ativa com vencimento já passado (rotina de atraso ainda não marcou) segue a carência e depois vira leitura, sem pausar", () => {
    const service = new AccountAccessDecisionService()
    const account = {
      billingOwnerId: "owner-1",
      subscriptionStatus: "active",
      subscriptionNextDueDate: new Date("2026-10-10T23:59:59.000Z"),
      hasPermanentSubscription: false,
      isBanned: false,
    }

    expect(service.decide(account, new Date("2026-10-11T04:00:00.000Z"))).toMatchObject({
      state: "allowed",
      billingGraceUntil: "2026-10-15T23:59:59.000Z",
    })
    expect(service.decide(account, new Date("2026-10-16T04:00:00.000Z"))).toMatchObject({
      state: "read_only",
      reason: "past_due",
    })
  })

  it.each(["past_due", "suspended", "canceled"])(
    "libera Member PRO vigente mesmo com status %s",
    (subscriptionStatus) => {
      const decision = new AccountAccessDecisionService().decide({
        billingOwnerId: "owner-1",
        subscriptionStatus,
        hasPermanentSubscription: false,
        memberProActive: true,
        isBanned: false,
      })

      expect(decision).toEqual({ state: "allowed" })
    }
  )

  it("mantém o banimento acima do Member PRO vigente", () => {
    const decision = new AccountAccessDecisionService().decide({
      billingOwnerId: "owner-1",
      subscriptionStatus: "suspended",
      hasPermanentSubscription: false,
      memberProActive: true,
      isBanned: true,
    })

    expect(decision).toEqual({ state: "restricted", reason: "banned" })
  })

  it("Member PRO expirado sem assinatura paga não pausa: entra na carência e depois em leitura", () => {
    const decision = new AccountAccessDecisionService().decide(
      {
        billingOwnerId: "owner-1",
        subscriptionStatus: null,
        hasPermanentSubscription: false,
        memberProActive: false,
        memberProBlocked: true,
        memberProAccessExpiresAt: new Date("2026-09-01T12:00:00.000Z"),
        isBanned: false,
      },
      new Date("2026-12-10T12:00:00.000Z")
    )

    expect(decision).toMatchObject({ state: "read_only", reason: "past_due" })
  })

  describe("Member PRO que não concedeu acesso, ou assinatura suspensa/cancelada, seguem restritos (achados da revisão de segurança)", () => {
    const service = new AccountAccessDecisionService()
    const base = {
      billingOwnerId: "owner-1",
      subscriptionStatus: null,
      hasPermanentSubscription: false,
      memberProActive: false,
      memberProBlocked: true,
      isBanned: false,
    }
    const now = new Date("2026-12-01T12:00:00.000Z")

    it("Member PRO que ainda não começou (expira no futuro) não ganha carência", () => {
      expect(
        service.decide({ ...base, memberProAccessExpiresAt: new Date("2027-03-01T12:00:00.000Z") }, now)
      ).toEqual({ state: "restricted", reason: "past_due" })
    })

    it("Member PRO sem data de expiração não ganha carência", () => {
      expect(service.decide({ ...base, memberProAccessExpiresAt: null }, now)).toEqual({
        state: "restricted",
        reason: "past_due",
      })
    })

    it("Member PRO expirado com assinatura cancelada segue restrito; suspensa vai para leitura", () => {
      const memberProAccessExpiresAt = new Date("2026-09-01T12:00:00.000Z")

      expect(
        service.decide({ ...base, subscriptionStatus: "canceled", memberProAccessExpiresAt }, now)
      ).toMatchObject({ state: "restricted" })
      expect(
        service.decide({ ...base, subscriptionStatus: "suspended", memberProAccessExpiresAt }, now)
      ).toEqual({ state: "read_only", reason: "suspended" })
    })
  })

  it("carência de cobrança (vencida há menos de 5 dias) libera o acesso e informa até quando", () => {
    const service = new AccountAccessDecisionService()
    const dueDate = new Date("2026-11-03T00:00:00.000Z")

    expect(service.decide({
      billingOwnerId: "owner-1",
      subscriptionStatus: "past_due",
      subscriptionNextDueDate: dueDate,
      hasPermanentSubscription: false,
      isBanned: false,
    }, new Date("2026-11-05T12:00:00.000Z"))).toEqual({
      state: "allowed",
      temporaryAccessGranted: true,
      temporaryAccessUntil: "2026-11-08T00:00:00.000Z",
      billingGraceUntil: "2026-11-08T00:00:00.000Z",
    })
  })

  it("concessão operacional não é tratada como vencimento (sem billingGraceUntil)", () => {
    const service = new AccountAccessDecisionService()
    const decision = service.decide({
      billingOwnerId: "owner-1",
      subscriptionStatus: "past_due",
      hasPermanentSubscription: false,
      temporaryAccessGranted: true,
      temporaryAccessUntil: new Date("2026-11-10T00:00:00.000Z"),
      isBanned: false,
    }, new Date("2026-11-05T12:00:00.000Z"))
    expect(decision).not.toHaveProperty("billingGraceUntil")
  })

  it("libera uma exceção de cobrança válida somente até sua expiração", () => {
    const service = new AccountAccessDecisionService()
    const until = new Date("2026-10-17T02:59:59.999Z")

    expect(service.decide({
      billingOwnerId: "owner-1",
      subscriptionStatus: "past_due",
      hasPermanentSubscription: false,
      temporaryAccessGranted: true,
      temporaryAccessUntil: until,
      isBanned: false,
    }, new Date("2026-10-16T12:00:00.000Z"))).toEqual({
      state: "allowed",
      temporaryAccessGranted: true,
      temporaryAccessUntil: until.toISOString(),
    })

    expect(service.decide({
      billingOwnerId: "owner-1",
      subscriptionStatus: "past_due",
      hasPermanentSubscription: false,
      temporaryAccessGranted: true,
      temporaryAccessUntil: until,
      isBanned: false,
    }, new Date("2026-10-17T03:00:00.000Z"))).toMatchObject({
      state: "read_only",
      reason: "past_due",
    })
  })

  it("libera assinatura anual válida sem grace", () => {
    const decision = new AccountAccessDecisionService().decide({
      billingOwnerId: "owner-1",
      subscriptionStatus: "past_due",
      subscriptionNextDueDate: new Date("2027-10-15T00:00:00.000Z"),
      hasPermanentSubscription: false,
      annualSubscriptionActive: true,
      temporaryAccessGranted: false,
      isBanned: false,
    })

    expect(decision).toEqual({ state: "allowed" })
  })

  it("mantém banimento acima da assinatura anual válida", () => {
    expect(new AccountAccessDecisionService().decide({
      billingOwnerId: "owner-1",
      subscriptionStatus: "active",
      hasPermanentSubscription: false,
      annualSubscriptionActive: true,
      isBanned: true,
    })).toEqual({ state: "restricted", reason: "banned" })
  })

  it("mantém banimento acima da exceção temporária", () => {
    expect(new AccountAccessDecisionService().decide({
      billingOwnerId: "owner-1",
      subscriptionStatus: "past_due",
      hasPermanentSubscription: false,
      temporaryAccessGranted: true,
      temporaryAccessUntil: new Date("2026-10-17T02:59:59.999Z"),
      isBanned: true,
    })).toEqual({ state: "restricted", reason: "banned" })
  })

  it("libera uma exceção operacional explicitamente indefinida", () => {
    expect(new AccountAccessDecisionService().decide({
      billingOwnerId: "owner-1",
      subscriptionStatus: "past_due",
      hasPermanentSubscription: false,
      temporaryAccessGranted: true,
      temporaryAccessUntil: null,
      isBanned: false,
    }, new Date("2099-12-31T23:59:59.000Z"))).toEqual({
      state: "allowed",
      temporaryAccessGranted: true,
      temporaryAccessUntil: null,
    })
  })

  it("mantém acesso normal durante os cinco dias após o vencimento", () => {
    const decision = new AccountAccessDecisionService().decide(
      {
        billingOwnerId: "owner-1",
        subscriptionStatus: "past_due",
        subscriptionNextDueDate: new Date("2026-10-10T00:00:00.000Z"),
        hasPermanentSubscription: false,
        isBanned: false,
      },
      new Date("2026-10-12T00:00:00.000Z"),
    )

    expect(decision).toMatchObject({ state: "allowed", temporaryAccessGranted: true })
  })

  it("muda para somente leitura após o fim dos cinco dias", () => {
    const decision = new AccountAccessDecisionService().decide(
      {
        billingOwnerId: "owner-1",
        subscriptionStatus: "past_due",
        subscriptionNextDueDate: new Date("2026-10-10T00:00:00.000Z"),
        hasPermanentSubscription: false,
        isBanned: false,
      },
      new Date("2026-10-16T00:00:00.000Z"),
    )

    expect(decision).toMatchObject({ state: "read_only", reason: "past_due" })
  })

  describe("calendário do vencimento: carência e somente leitura sem corte fixo", () => {
    const pastDue = {
      billingOwnerId: "owner-1",
      subscriptionStatus: "past_due",
      subscriptionNextDueDate: new Date("2026-10-10T00:00:00.000Z"),
      hasPermanentSubscription: false,
      isBanned: false,
    }

    it("segue em somente leitura a partir do dia 6 após o vencimento", () => {
      const decision = new AccountAccessDecisionService().decide(
        pastDue,
        new Date("2026-10-24T23:59:59.999Z"),
      )

      expect(decision).toMatchObject({ state: "read_only", reason: "past_due" })
    })

    it("não existe corte para bloqueio total por dias de atraso: continua em read_only", () => {
      const decision = new AccountAccessDecisionService().decide(
        pastDue,
        new Date("2026-10-25T00:00:00.000Z"),
      )

      expect(decision).toMatchObject({ state: "read_only", reason: "past_due" })
    })

    it("continua em read_only meses depois, enquanto o status seguir past_due", () => {
      const decision = new AccountAccessDecisionService().decide(
        pastDue,
        new Date("2027-03-01T12:00:00.000Z"),
      )

      expect(decision).toMatchObject({ state: "read_only", reason: "past_due" })
    })

    it("uma concessão expirada cede lugar à carência por vencimento (leitura, não bloqueio)", () => {
      const decision = new AccountAccessDecisionService().decide(
        {
          ...pastDue,
          temporaryAccessGranted: true,
          temporaryAccessUntil: new Date("2026-10-12T03:00:00.000Z"),
        },
        new Date("2026-10-26T12:00:00.000Z"),
      )

      expect(decision).toMatchObject({ state: "read_only", reason: "past_due" })
    })

    it("a carência de cinco dias e a somente leitura a partir do dia 6 seguem iguais", () => {
      const service = new AccountAccessDecisionService()

      expect(service.decide(pastDue, new Date("2026-10-14T23:59:59.999Z"))).toMatchObject({
        state: "allowed",
        temporaryAccessGranted: true,
      })
      expect(service.decide(pastDue, new Date("2026-10-15T00:00:00.000Z"))).toMatchObject({
        state: "read_only",
        reason: "past_due",
      })
    })
  })

  describe("endurecimento da concessão temporária", () => {
    const base = {
      billingOwnerId: "owner-1",
      subscriptionNextDueDate: null,
      hasPermanentSubscription: false,
      isBanned: false,
    }
    const now = new Date("2026-10-20T12:00:00.000Z")
    const future = new Date("2026-11-19T03:00:00.000Z")
    const past = new Date("2026-10-01T03:00:00.000Z")

    it("ignora uma data residual quando a concessão não está marcada como ativa", () => {
      const decision = new AccountAccessDecisionService().decide(
        { ...base, subscriptionStatus: "suspended", temporaryAccessGranted: false, temporaryAccessUntil: future },
        now,
      )

      expect(decision).toEqual({ state: "read_only", reason: "suspended" })
    })

    it("ignora a data residual quando temporaryAccessGranted nem foi informado", () => {
      const decision = new AccountAccessDecisionService().decide(
        { ...base, subscriptionStatus: "canceled", temporaryAccessUntil: future },
        now,
      )

      expect(decision).toEqual({ state: "restricted", reason: "canceled" })
    })

    it("mantém a concessão ativa do Backoffice liberando contas suspended", () => {
      const decision = new AccountAccessDecisionService().decide(
        { ...base, subscriptionStatus: "suspended", temporaryAccessGranted: true, temporaryAccessUntil: future },
        now,
      )

      expect(decision).toMatchObject({ state: "allowed", temporaryAccessGranted: true })
    })

    it("concessão expirada: suspensa fica em leitura (reason suspended) e cancelada segue restrita", () => {
      const decide = (status: "suspended" | "canceled") =>
        new AccountAccessDecisionService().decide(
          { ...base, subscriptionStatus: status, temporaryAccessGranted: true, temporaryAccessUntil: past },
          now,
        )

      expect(decide("suspended")).toEqual({ state: "read_only", reason: "suspended" })
      expect(decide("canceled")).toEqual({ state: "restricted", reason: "canceled" })
    })

    it("mantém somente leitura para past_due com a concessão expirada", () => {
      const decision = new AccountAccessDecisionService().decide(
        { ...base, subscriptionStatus: "past_due", temporaryAccessGranted: true, temporaryAccessUntil: past },
        now,
      )

      expect(decision).toMatchObject({ state: "read_only", reason: "past_due" })
    })
  })
})
