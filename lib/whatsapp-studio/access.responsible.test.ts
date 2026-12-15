import { describe, expect, it } from "bun:test"
import { UserFunction, UserRole } from "@prisma/client"
import { canViewWhatsAppConversation } from "./access"

const operator = (profileId: string) => ({
  isMaster: false,
  profileId,
  teamMember: { role: UserRole.operator, functions: [UserFunction.SDR] },
})

const owned = { sdrProfileId: "sdr-1", closerProfileId: "closer-1", responsibleProfileId: "resp-1" }

describe("canViewWhatsAppConversation: responsável", () => {
  it("o responsável enxerga a conversa mesmo sem ser SDR nem closer", () => {
    expect(canViewWhatsAppConversation(operator("resp-1"), owned)).toBe(true)
  })

  it("operador que não é SDR, closer nem responsável não enxerga", () => {
    expect(canViewWhatsAppConversation(operator("outro"), owned)).toBe(false)
  })

  it("responsável definido não torna a conversa 'sem dono' para os demais", () => {
    const onlyResponsible = { sdrProfileId: null, closerProfileId: null, responsibleProfileId: "resp-1" }
    // Sem SDR e sem closer continua visível ao time, como hoje.
    expect(canViewWhatsAppConversation(operator("outro"), onlyResponsible)).toBe(true)
  })
})
