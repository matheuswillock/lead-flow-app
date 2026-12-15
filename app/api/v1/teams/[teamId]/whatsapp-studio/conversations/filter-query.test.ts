import { describe, expect, it } from "bun:test"
import { parseCsvParam } from "./filter-query"

describe("parseCsvParam", () => {
  it("splits comma-separated values, trims them and drops empty entries", () => {
    expect(parseCsvParam("new_opportunity, proposal, ,")).toEqual([
      "new_opportunity",
      "proposal",
    ])
  })

  it("preserves none as the explicit unassigned filter value", () => {
    expect(parseCsvParam("none")).toEqual(["none"])
  })

  it("returns no values for a missing parameter", () => {
    expect(parseCsvParam(null)).toEqual([])
  })
})
