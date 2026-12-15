import { describe, expect, it } from "bun:test"
import { getStatusesAllowedToAdvanceTo } from "./message-status"

describe("getStatusesAllowedToAdvanceTo", () => {
  it("read só sobrescreve estados anteriores (nunca read→delivered)", () => {
    const allowed = getStatusesAllowedToAdvanceTo("read")
    expect(allowed).toContain("sent")
    expect(allowed).toContain("delivered")
    expect(allowed).not.toContain("read")
  })

  it("delivered não regride um read que chegou antes", () => {
    expect(getStatusesAllowedToAdvanceTo("delivered")).not.toContain("read")
    expect(getStatusesAllowedToAdvanceTo("delivered")).toContain("sent")
  })
})
