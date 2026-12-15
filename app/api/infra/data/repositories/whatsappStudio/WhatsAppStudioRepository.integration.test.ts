import { afterAll, beforeAll, describe, expect, it } from "bun:test"
import { randomUUID } from "node:crypto"
import { prisma } from "@/app/api/infra/data/prisma"
import { WhatsAppStudioRepository } from "./WhatsAppStudioRepository"

/**
 * Contra o Postgres real do stack de containers: filtros da listagem, escopo por time,
 * edição e exclusão de mensagem. Os unitários mockam o Prisma, então não veem o schema
 * de verdade (colunas, FKs, SetNull, guardas `deletedAt: null`).
 *
 * Rode dentro do stack (não no host):
 *   podman compose -p <projeto> -f docker-compose.test.yml --profile tests run --rm tests \
 *     env WHATSAPP_STUDIO_INTEGRATION_TEST=1 bun test --isolate \
 *     app/api/infra/data/repositories/whatsappStudio/WhatsAppStudioRepository.integration.test.ts
 * Ainda não está ligado em `test:integration` (package.json): precisa de uma linha lá.
 */
const RUN_INTEGRATION =
  process.env.WHATSAPP_STUDIO_INTEGRATION_TEST === "1" && Boolean(process.env.DATABASE_URL)

describe.skipIf(!RUN_INTEGRATION)("WhatsAppStudioRepository × Postgres", () => {
  const repository = new WhatsAppStudioRepository()
  const profileIds: string[] = []
  const teamIds: string[] = []

  let teamId = ""
  let otherTeamId = ""
  let sdrProfileId = ""
  let otherOperatorId = ""
  let convOwnedId = ""
  let convOtherOperatorId = ""
  let convUnownedId = ""
  let outboundMessageId = ""

  async function createProfile(label: string): Promise<string> {
    const profile = await prisma.profile.create({
      data: {
        supabaseId: randomUUID(),
        email: `wa.integration.${label}.${randomUUID()}@example.com`,
        fullName: `WA ${label}`,
        isMaster: false,
        role: "operator",
        hasPermanentSubscription: false,
        subscriptionStatus: "active",
      },
      select: { id: true },
    })
    profileIds.push(profile.id)
    return profile.id
  }

  async function createTeam(masterId: string): Promise<{ teamId: string; connectionId: string }> {
    const team = await prisma.team.create({
      data: { name: `WA Integration ${randomUUID().slice(0, 8)}`, masterId },
      select: { id: true },
    })
    teamIds.push(team.id)
    const connection = await prisma.teamWhatsAppConnection.create({
      data: {
        teamId: team.id,
        sessionId: `team-${team.id}`,
        webhookToken: randomUUID(),
        status: "connected",
        isEnabled: true,
        createdByProfileId: masterId,
      },
      select: { id: true },
    })
    return { teamId: team.id, connectionId: connection.id }
  }

  async function createConversation(input: {
    teamId: string
    connectionId: string
    contactName: string
    contactPhone: string
    sdrProfileId: string | null
    lastMessageAt: Date
  }): Promise<string> {
    const conversation = await prisma.whatsAppStudioConversation.create({
      data: { ...input, contactJid: `${input.contactPhone}@s.whatsapp.net` },
      select: { id: true },
    })
    return conversation.id
  }

  beforeAll(async () => {
    const masterId = await createProfile("master")
    sdrProfileId = await createProfile("sdr")
    otherOperatorId = await createProfile("other")

    const own = await createTeam(masterId)
    teamId = own.teamId
    const other = await createTeam(masterId)
    otherTeamId = other.teamId

    convOwnedId = await createConversation({
      teamId,
      connectionId: own.connectionId,
      contactName: "Maria Teste",
      contactPhone: "5511900000001",
      sdrProfileId,
      lastMessageAt: new Date("2026-12-10T10:00:00Z"),
    })
    convOtherOperatorId = await createConversation({
      teamId,
      connectionId: own.connectionId,
      contactName: "Joana Teste",
      contactPhone: "5511900000002",
      sdrProfileId: otherOperatorId,
      lastMessageAt: new Date("2026-12-10T11:00:00Z"),
    })
    convUnownedId = await createConversation({
      teamId,
      connectionId: own.connectionId,
      contactName: "Carlos Teste",
      contactPhone: "5511900000003",
      sdrProfileId: null,
      lastMessageAt: new Date("2026-12-10T12:00:00Z"),
    })

    const message = await prisma.whatsAppStudioMessage.create({
      data: {
        conversationId: convOwnedId,
        teamId,
        externalMessageId: `ext-${randomUUID()}`,
        direction: "outbound",
        type: "text",
        content: "texto original",
        status: "sent",
        sentByProfileId: sdrProfileId,
        timestamp: new Date(),
      },
      select: { id: true },
    })
    outboundMessageId = message.id
  })

  afterAll(async () => {
    await prisma.team.deleteMany({ where: { id: { in: teamIds } } })
    await prisma.profile.deleteMany({ where: { id: { in: profileIds } } })
    await prisma.$disconnect()
  })

  describe("listConversations", () => {
    it("operador vê as próprias conversas e as sem dono, nunca a de outro operador", async () => {
      const result = await repository.listConversations({
        teamId,
        restrictToProfileId: sdrProfileId,
        limit: 10,
      })
      const ids = result.items.map((item) => item.id)

      expect(ids).toContain(convOwnedId)
      expect(ids).toContain(convUnownedId)
      expect(ids).not.toContain(convOtherOperatorId)
    })

    it("sem restrição (gestor) vê todas as conversas do time", async () => {
      const result = await repository.listConversations({
        teamId,
        restrictToProfileId: null,
        limit: 10,
      })
      expect(result.items.map((item) => item.id).sort()).toEqual(
        [convOwnedId, convOtherOperatorId, convUnownedId].sort(),
      )
    })

    it("busca por nome é case-insensitive e restrita ao time", async () => {
      const result = await repository.listConversations({
        teamId,
        restrictToProfileId: null,
        search: "maria",
        limit: 10,
      })
      expect(result.items.map((item) => item.id)).toEqual([convOwnedId])

      const otherTeam = await repository.listConversations({
        teamId: otherTeamId,
        restrictToProfileId: null,
        search: "maria",
        limit: 10,
      })
      expect(otherTeam.items).toEqual([])
    })

    it("busca por dígitos do telefone encontra o contato", async () => {
      const result = await repository.listConversations({
        teamId,
        restrictToProfileId: null,
        search: "900000003",
        limit: 10,
      })
      expect(result.items.map((item) => item.id)).toEqual([convUnownedId])
    })

    it("pagina por cursor sem repetir nem perder conversas", async () => {
      const first = await repository.listConversations({ teamId, restrictToProfileId: null, limit: 2 })
      expect(first.items).toHaveLength(2)
      expect(first.nextCursor).not.toBeNull()

      const second = await repository.listConversations({
        teamId,
        restrictToProfileId: null,
        limit: 2,
        cursor: first.nextCursor ?? undefined,
      })
      const seen = [...first.items, ...second.items].map((item) => item.id)
      expect(new Set(seen).size).toBe(3)
      expect(second.nextCursor).toBeNull()
    })
  })

  describe("mensagem: escopo por time", () => {
    it("findMessageForAction devolve a mensagem só para o time dono", async () => {
      const own = await repository.findMessageForAction(teamId, outboundMessageId)
      expect(own?.id).toBe(outboundMessageId)
      expect(own?.conversation.connection.sessionId).toBe(`team-${teamId}`)

      const foreign = await repository.findMessageForAction(otherTeamId, outboundMessageId)
      expect(foreign).toBeNull()
    })
  })

  describe("edição", () => {
    it("updateMessageContent grava texto e editedAt no time certo", async () => {
      const editedAt = new Date("2026-12-15T12:01:00Z")
      await repository.updateMessageContent(teamId, outboundMessageId, "texto editado", editedAt)

      const row = await prisma.whatsAppStudioMessage.findUnique({
        where: { id: outboundMessageId },
        select: { content: true, editedAt: true },
      })
      expect(row?.content).toBe("texto editado")
      expect(row?.editedAt?.toISOString()).toBe(editedAt.toISOString())
    })

    it("updateMessageContent de outro time não altera a linha", async () => {
      await repository.updateMessageContent(otherTeamId, outboundMessageId, "invadido", new Date())

      const row = await prisma.whatsAppStudioMessage.findUnique({
        where: { id: outboundMessageId },
        select: { content: true },
      })
      expect(row?.content).toBe("texto editado")
    })
  })

  describe("exclusão", () => {
    it("markMessageDeleted marca apagada, limpa conteúdo e registra quem apagou", async () => {
      const deletedAt = new Date("2026-12-15T12:05:00Z")
      await repository.markMessageDeleted(teamId, outboundMessageId, sdrProfileId, deletedAt)

      const row = await prisma.whatsAppStudioMessage.findUnique({
        where: { id: outboundMessageId },
        select: { content: true, deletedAt: true, deletedByProfileId: true },
      })
      expect(row?.deletedAt?.toISOString()).toBe(deletedAt.toISOString())
      expect(row?.deletedByProfileId).toBe(sdrProfileId)
      expect(row?.content).toBeNull()
    })

    it("apagar de novo não sobrescreve quem apagou nem a data (guarda deletedAt: null)", async () => {
      await repository.markMessageDeleted(
        teamId,
        outboundMessageId,
        otherOperatorId,
        new Date("2026-12-15T13:00:00Z"),
      )

      const row = await prisma.whatsAppStudioMessage.findUnique({
        where: { id: outboundMessageId },
        select: { deletedAt: true, deletedByProfileId: true },
      })
      expect(row?.deletedByProfileId).toBe(sdrProfileId)
      expect(row?.deletedAt?.toISOString()).toBe("2026-12-15T12:05:00.000Z")
    })

    it("mensagem citada apagada zera quotedMessageId na mensagem que a citava (SetNull)", async () => {
      const quoting = await prisma.whatsAppStudioMessage.create({
        data: {
          conversationId: convUnownedId,
          teamId,
          externalMessageId: `ext-${randomUUID()}`,
          direction: "outbound",
          type: "text",
          content: "respondendo",
          status: "sent",
          sentByProfileId: sdrProfileId,
          timestamp: new Date(),
          quotedMessageId: outboundMessageId,
        },
        select: { id: true },
      })

      await prisma.whatsAppStudioMessage.delete({ where: { id: outboundMessageId } })
      outboundMessageId = ""

      const row = await prisma.whatsAppStudioMessage.findUnique({
        where: { id: quoting.id },
        select: { quotedMessageId: true },
      })
      expect(row?.quotedMessageId).toBeNull()
    })
  })
})
