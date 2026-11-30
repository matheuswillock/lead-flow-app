import { describe, expect, it } from "bun:test"
import { getAccountReturnPath } from "./whatsappVerification.client"

const profileId = "123e4567-e89b-12d3-a456-426614174000"
describe("account return path", () => {
  it("keeps the requested app route only when it belongs to the active profile", () => {
    expect(getAccountReturnPath(`/${profileId}/crm?board=active`, profileId)).toBe(
      `/${profileId}/crm`,
    )
    expect(getAccountReturnPath("/another-profile/crm", profileId)).toBeNull()
    expect(getAccountReturnPath("//outside.example", profileId)).toBeNull()
  })

})
