import { expect, test } from "bun:test"
import type { DirectoryUser } from "@/lib/teams/team-directory"
import { mergeMemberEdits, recordMemberEdits } from "./teamMembers"

const person = (id: string, teamId?: string) =>
  ({ id, memberships: teamId ? [{ teamId, role: "operator", functions: [], permissions: [] }] : [] }) as unknown as DirectoryUser

test("quem entrou ou saiu do time com o diálogo aberto continua como ficou ao salvar", () => {
  const opened = [person("ana", "t"), person("bia", "t"), person("caio"), person("dani")]
  const shown = mergeMemberEdits(opened, "t", {})
  const edits = recordMemberEdits({}, shown, { bia: "operator", caio: "manager" })

  // Antes de salvar, por outro caminho, "bia" sai do time e "dani" entra.
  const refreshed = [person("ana", "t"), person("bia"), person("caio"), person("dani", "t")]
  expect(mergeMemberEdits(refreshed, "t", edits)).toEqual({
    caio: "manager",
    dani: "operator",
  })
})
