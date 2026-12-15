import { describe, expect, it } from "bun:test"
import {
  findConversationFilterError,
  normalizeAssignmentFilter,
  parseFilterList,
} from "./conversation-filters"

const TAG_A = "11111111-1111-4111-8111-111111111111"
const TAG_B = "22222222-2222-4222-8222-222222222222"
const PROFILE = "33333333-3333-4333-8333-333333333333"

describe("parseFilterList", () => {
  it("splits comma-separated values, trimming, dropping empties and duplicates", () => {
    expect(parseFilterList(` ${TAG_A} , ,${TAG_B},${TAG_A}`)).toEqual([TAG_A, TAG_B])
  })

  it("returns an empty list when the param is missing or blank", () => {
    expect(parseFilterList(undefined)).toEqual([])
    expect(parseFilterList(null)).toEqual([])
    expect(parseFilterList("")).toEqual([])
    expect(parseFilterList(" , ")).toEqual([])
  })
})

describe("findConversationFilterError", () => {
  it("accepts valid tags, lead statuses and assignment ids", () => {
    expect(
      findConversationFilterError({
        tagIds: [TAG_A],
        leadStatuses: ["new_opportunity", "invoicePayment"],
        responsibleIds: [PROFILE, "none"],
        sdrIds: ["none"],
        closerIds: [],
      }),
    ).toBeNull()
  })

  it("rejects a tag id that is not a uuid", () => {
    expect(findConversationFilterError({ tagIds: ["tag-1"] })).toBe("Etiqueta inválida no filtro")
  })

  it("rejects an unknown lead status", () => {
    expect(findConversationFilterError({ leadStatuses: ["won"] })).toBe(
      "Status de lead inválido no filtro",
    )
  })

  it("accepts none only inside assignment lists, never as a tag", () => {
    expect(findConversationFilterError({ closerIds: ["none"] })).toBeNull()
    expect(findConversationFilterError({ tagIds: ["none"] })).toBe("Etiqueta inválida no filtro")
  })

  it("rejects an assignment value that is neither none nor a uuid", () => {
    expect(findConversationFilterError({ sdrIds: [PROFILE, "nobody"] })).toBe(
      "Responsável inválido no filtro",
    )
  })
})

describe("normalizeAssignmentFilter", () => {
  it("does not filter when the list is missing or empty", () => {
    expect(normalizeAssignmentFilter(undefined)).toBeNull()
    expect(normalizeAssignmentFilter([])).toBeNull()
  })

  it("keeps real ids as an IN list", () => {
    expect(normalizeAssignmentFilter([PROFILE])).toEqual({
      profileIds: [PROFILE],
      includeUnassigned: false,
    })
  })

  it("turns none into unassigned without leaking it into the ids", () => {
    expect(normalizeAssignmentFilter(["none"])).toEqual({
      profileIds: [],
      includeUnassigned: true,
    })
  })

  it("combines none with real ids so both match", () => {
    expect(normalizeAssignmentFilter([PROFILE, "none"])).toEqual({
      profileIds: [PROFILE],
      includeUnassigned: true,
    })
  })
})
