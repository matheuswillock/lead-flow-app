import { describe, expect, test } from "bun:test"
import {
  resolveOwnerOptions,
  resolveOwnerPatch,
  resolveOwnerRoleAccess,
} from "./whatsAppOwnerRules"
import type { TeamMemberOption } from "../context/WhatsAppStudioFilterTypes"

const EMPTY = { responsibleProfileId: null }

describe("resolveOwnerPatch", () => {
  test("SDR preenche o responsável quando ele está vazio", () => {
    expect(resolveOwnerPatch("sdr", "sdr-1", EMPTY)).toEqual({
      sdrProfileId: "sdr-1",
      responsibleProfileId: "sdr-1",
    })
  })

  test("SDR não sobrescreve um responsável já preenchido", () => {
    expect(resolveOwnerPatch("sdr", "sdr-1", { responsibleProfileId: "mgr-9" })).toEqual({
      sdrProfileId: "sdr-1",
    })
  })

  test("X do SDR envia null sem tocar no responsável", () => {
    expect(resolveOwnerPatch("sdr", null, { responsibleProfileId: "mgr-9" })).toEqual({
      sdrProfileId: null,
    })
  })

  test("X do responsável envia null", () => {
    expect(resolveOwnerPatch("responsible", null, EMPTY)).toEqual({ responsibleProfileId: null })
  })

  test("Closer envia só o próprio campo e não mexe no responsável", () => {
    expect(resolveOwnerPatch("closer", "closer-1", EMPTY)).toEqual({ closerProfileId: "closer-1" })
    expect(resolveOwnerPatch("closer", null, EMPTY)).toEqual({ closerProfileId: null })
  })
})

describe("resolveOwnerRoleAccess", () => {
  const operator = { isMaster: false, role: "operator", profileId: "op-1", functions: ["SDR"] }

  test("responsável é editável só por master ou manager", () => {
    expect(resolveOwnerRoleAccess("responsible", { ...operator, role: "manager" }, false)).toBe("full")
    expect(resolveOwnerRoleAccess("responsible", { ...operator, isMaster: true }, false)).toBe("full")
    expect(resolveOwnerRoleAccess("responsible", { ...operator, role: "backoffice" }, true)).toBe("none")
    expect(resolveOwnerRoleAccess("responsible", operator, true)).toBe("none")
  })

  test("SDR e Closer são editáveis por master, manager e backoffice", () => {
    for (const role of ["manager", "backoffice"]) {
      expect(resolveOwnerRoleAccess("sdr", { ...operator, role }, false)).toBe("full")
      expect(resolveOwnerRoleAccess("closer", { ...operator, role }, false)).toBe("full")
    }
  })

  test("operador só se atribui ao próprio papel em conversa sem dono", () => {
    expect(resolveOwnerRoleAccess("sdr", operator, true)).toBe("self")
    expect(resolveOwnerRoleAccess("sdr", operator, false)).toBe("none")
    expect(resolveOwnerRoleAccess("closer", operator, true)).toBe("none")
  })
})

describe("resolveOwnerOptions", () => {
  const members: TeamMemberOption[] = [
    { profileId: "op-1", fullName: "Ana", email: "ana@x.com", profileIconUrl: null, role: "operator", functions: ["SDR"] },
    { profileId: "cl-1", fullName: "Bruno", email: "bruno@x.com", profileIconUrl: null, role: "operator", functions: ["CLOSER"] },
    { profileId: "mg-1", fullName: "Carla", email: "carla@x.com", profileIconUrl: null, role: "manager", functions: [] },
  ]

  test("Responsável lista todos os membros; SDR e Closer filtram pela função", () => {
    expect(resolveOwnerOptions("responsible", "full", members, null)).toHaveLength(3)
    expect(resolveOwnerOptions("sdr", "full", members, null).map((m) => m.profileId)).toEqual(["op-1"])
    expect(resolveOwnerOptions("closer", "full", members, null).map((m) => m.profileId)).toEqual(["cl-1"])
  })

  test("acesso self restringe a opção ao próprio operador", () => {
    expect(resolveOwnerOptions("sdr", "self", members, "op-1").map((m) => m.profileId)).toEqual(["op-1"])
    expect(resolveOwnerOptions("closer", "none", members, "cl-1")).toEqual([])
  })
})
