import { describe, expect, it } from "bun:test"
import { UserFunction, UserRole } from "@prisma/client"
import {
  canAssignWhatsAppConversation,
  canManageWhatsAppConnection,
  canViewWhatsAppConversation,
  resolveOperatorSelfAssignTarget,
} from "./access"

function makeAccess(overrides: {
  isMaster?: boolean
  role?: UserRole
  functions?: UserFunction[]
  canManageTeamWhatsApp?: boolean
  profileId?: string
}) {
  return {
    isMaster: overrides.isMaster ?? false,
    profileId: overrides.profileId ?? "profile-1",
    canManageTeamWhatsApp: overrides.canManageTeamWhatsApp ?? false,
    teamMember: {
      role: overrides.role ?? UserRole.operator,
      functions: overrides.functions ?? [UserFunction.SDR],
    },
  }
}

describe("WhatsApp Studio access rules", () => {
  describe("canManageWhatsAppConnection", () => {
    it("allows master regardless of delegation flag", () => {
      expect(
        canManageWhatsAppConnection(
          makeAccess({ isMaster: true, role: UserRole.manager, canManageTeamWhatsApp: false }),
        ),
      ).toBe(true)
    })

    it("allows delegated manager and denies non-delegated manager or operator", () => {
      expect(
        canManageWhatsAppConnection(
          makeAccess({ role: UserRole.manager, canManageTeamWhatsApp: true }),
        ),
      ).toBe(true)
      expect(
        canManageWhatsAppConnection(
          makeAccess({ role: UserRole.manager, canManageTeamWhatsApp: false }),
        ),
      ).toBe(false)
      expect(
        canManageWhatsAppConnection(
          makeAccess({ role: UserRole.operator, canManageTeamWhatsApp: true }),
        ),
      ).toBe(false)
    })
  })

  describe("canViewWhatsAppConversation", () => {
    const unowned = { sdrProfileId: null, closerProfileId: null }
    const assignedToOther = { sdrProfileId: "other-sdr", closerProfileId: "other-closer" }
    const assignedToMeAsCloser = { sdrProfileId: "other-sdr", closerProfileId: "profile-1" }

    it("allows master, manager and backoffice to view any conversation", () => {
      expect(canViewWhatsAppConversation(makeAccess({ isMaster: true }), assignedToOther)).toBe(true)
      expect(
        canViewWhatsAppConversation(makeAccess({ role: UserRole.manager }), assignedToOther),
      ).toBe(true)
      expect(
        canViewWhatsAppConversation(makeAccess({ role: UserRole.backoffice }), assignedToOther),
      ).toBe(true)
    })

    it("restricts operator to own conversations and unowned conversations", () => {
      const op = makeAccess({ role: UserRole.operator, profileId: "profile-1" })
      expect(canViewWhatsAppConversation(op, unowned)).toBe(true)
      expect(canViewWhatsAppConversation(op, assignedToMeAsCloser)).toBe(true)
      expect(canViewWhatsAppConversation(op, assignedToOther)).toBe(false)
    })
  })

  describe("canAssignWhatsAppConversation", () => {
    const unowned = { sdrProfileId: null, closerProfileId: null }
    const owned = { sdrProfileId: "other-sdr", closerProfileId: null }

    it("allows operator only to self-assign unowned conversations", () => {
      const op = makeAccess({ role: UserRole.operator, profileId: "profile-1" })
      expect(canAssignWhatsAppConversation(op, unowned, { sdrProfileId: "profile-1" })).toBe(true)
      expect(canAssignWhatsAppConversation(op, unowned, { sdrProfileId: "other-sdr" })).toBe(false)
      expect(canAssignWhatsAppConversation(op, owned, { sdrProfileId: "profile-1" })).toBe(false)
    })

    it("allows manager, backoffice and master to assign any operator", () => {
      const mgr = makeAccess({ role: UserRole.manager, profileId: "mgr-1" })
      expect(
        canAssignWhatsAppConversation(mgr, owned, {
          sdrProfileId: "other-sdr",
          closerProfileId: "closer-2",
        }),
      ).toBe(true)
    })
  })

  describe("resolveOperatorSelfAssignTarget", () => {
    it("maps CLOSER-only operator to closerProfileId and SDR to sdrProfileId", () => {
      expect(
        resolveOperatorSelfAssignTarget(
          makeAccess({ profileId: "op-1", functions: [UserFunction.CLOSER] }),
        ),
      ).toEqual({ closerProfileId: "op-1" })
      expect(
        resolveOperatorSelfAssignTarget(
          makeAccess({ profileId: "op-2", functions: [UserFunction.SDR] }),
        ),
      ).toEqual({ sdrProfileId: "op-2" })
    })

    it("operador sem função SDR nem CLOSER não tem papel a assumir", () => {
      expect(
        resolveOperatorSelfAssignTarget(makeAccess({ profileId: "op-3", functions: [] })),
      ).toEqual({})
    })

    it("operador com SDR e CLOSER assume como SDR", () => {
      expect(
        resolveOperatorSelfAssignTarget(
          makeAccess({ profileId: "op-4", functions: [UserFunction.SDR, UserFunction.CLOSER] }),
        ),
      ).toEqual({ sdrProfileId: "op-4" })
    })
  })
})
