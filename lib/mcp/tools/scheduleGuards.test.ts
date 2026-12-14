import { describe, expect, it } from "bun:test"
import { getScheduleMeetingBlocker, getUpdateMeetingBlocker } from "./scheduleGuards"

describe("getScheduleMeetingBlocker", () => {
  it("bloqueia lead sem e-mail e aponta studio_update_lead", () => {
    const message = getScheduleMeetingBlocker({ email: null, closerId: "c1" }, {})
    expect(message).toContain("e-mail")
    expect(message).toContain("studio_update_lead")
  })

  it("trata e-mail só com espaços como ausente", () => {
    expect(getScheduleMeetingBlocker({ email: "   ", closerId: "c1" }, {})).not.toBeNull()
  })

  it("bloqueia quando não há closer no input nem no lead", () => {
    const message = getScheduleMeetingBlocker({ email: "a@b.com", closerId: null }, {})
    expect(message).toContain("closerId")
    expect(message).toContain("studio_list_available_slots")
  })

  it("libera com e-mail e closer vindo do input", () => {
    expect(getScheduleMeetingBlocker({ email: "a@b.com" }, { closerId: "c1" })).toBeNull()
  })

  it("libera com e-mail e closer já definido no lead", () => {
    expect(getScheduleMeetingBlocker({ email: "a@b.com", closerId: "c1" }, {})).toBeNull()
  })
})

describe("getUpdateMeetingBlocker", () => {
  it("bloqueia lead sem agendamento e aponta studio_schedule_meeting", () => {
    expect(getUpdateMeetingBlocker(null)).toContain("studio_schedule_meeting")
  })

  it("libera quando existe agendamento", () => {
    expect(getUpdateMeetingBlocker({ id: "s1" })).toBeNull()
  })
})
