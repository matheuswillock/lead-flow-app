import { describe, expect, it } from "bun:test"
import { LeadStatus } from "@prisma/client"
import { POST_MEETING_STATUSES, buildMeetingHeldWhere, calcNoShowRate, isMeetingHeld } from "./meetingHeld"

describe("buildMeetingHeldWhere", () => {
  it("considera realizada a reunião marcada como realizada ou o lead que avançou no funil", () => {
    expect(buildMeetingHeldWhere()).toEqual({
      OR: [{ meetingHeald: "yes" }, { meetingHeald: null, status: { in: POST_MEETING_STATUSES } }],
    })
  })

  it("não trata como realizada a reunião de lead que não avançou no funil", () => {
    for (const status of [
      LeadStatus.new_opportunity,
      LeadStatus.scheduled,
      LeadStatus.no_show,
      LeadStatus.disqualified,
      LeadStatus.opportunityLost,
    ]) {
      expect(POST_MEETING_STATUSES).not.toContain(status)
    }
  })
})

describe("calcNoShowRate", () => {
  it("divide os no-shows pelas reuniões com desfecho (realizadas + no-shows)", () => {
    // Gabarito JCL/nov-2026, SARA FERREIRA: 32 realizadas e 72 no-shows
    expect(calcNoShowRate(72, 32)).toBe(69.23)
    expect(calcNoShowRate(1, 1)).toBe(50)
  })

  it("devolve 0 quando não há reunião com desfecho", () => {
    expect(calcNoShowRate(0, 0)).toBe(0)
  })
})

describe("isMeetingHeld", () => {
  it("é realizada quando marcada como realizada, mesmo que o lead não tenha avançado", () => {
    expect(isMeetingHeld({ meetingHeald: "yes", status: LeadStatus.scheduled })).toBe(true)
  })

  it("é realizada quando o lead avançou no funil sem a marcação", () => {
    expect(isMeetingHeld({ meetingHeald: null, status: LeadStatus.offerNegotiation })).toBe(true)
  })

  it("não é realizada quando ainda está agendado, em no-show ou foi marcada como não realizada", () => {
    expect(isMeetingHeld({ meetingHeald: null, status: LeadStatus.scheduled })).toBe(false)
    expect(isMeetingHeld({ meetingHeald: null, status: LeadStatus.no_show })).toBe(false)
    expect(isMeetingHeld({ meetingHeald: "no", status: LeadStatus.offerNegotiation })).toBe(false)
  })
})
