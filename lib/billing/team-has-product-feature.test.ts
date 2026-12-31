import { describe, expect, it, mock } from "bun:test"

let mockTeamResponse: unknown = null
let mockProductsResponse: Array<{ featureSlugs: string[] }> = []

mock.module("@/app/api/infra/data/prisma", () => ({
  prisma: {
    team: {
      findUnique: async () => mockTeamResponse,
    },
    backofficeProduct: {
      findMany: async () => mockProductsResponse,
    },
  },
}))

const { teamHasProductFeature } = await import("./team-has-product-feature")

describe("teamHasProductFeature permanent subscription exclusion", () => {
  it("does NOT auto-grant discador on permanent subscription without grant or product", async () => {
    mockTeamResponse = {
      master: {
        hasPermanentSubscription: true,
        backofficeFeatureGrants: [],
        backofficeSubscriptions: [],
        subscription: { hasPermanentSubscription: true, productId: null },
      },
    }
    mockProductsResponse = []

    expect(await teamHasProductFeature("team-1", "discador", "discador")).toBe(false)
    expect(await teamHasProductFeature("team-1", "crm", "crm")).toBe(true)
  })

  it("grants discador when there is an explicit BETA grant", async () => {
    mockTeamResponse = {
      master: {
        hasPermanentSubscription: false,
        backofficeFeatureGrants: [{ id: "grant-1" }],
        backofficeSubscriptions: [],
        subscription: null,
      },
    }
    mockProductsResponse = []

    expect(await teamHasProductFeature("team-1", "discador", "discador")).toBe(true)
  })
})
