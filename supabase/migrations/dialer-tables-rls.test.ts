import { describe, expect, it } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"

const MIGRATION_PATH = join(
  __dirname,
  "20261230130944_add-dialer-foundation.sql",
)

const DIALER_TABLES = [
  "dialer_provider_accounts",
  "dialer_license_seats",
  "dialer_team_configs",
  "dialer_radar_rule_sets",
  "dialer_call_monitorings",
  "dialer_audit_logs",
  "dialer_call_logs",
  "dialer_daily_agent_snapshots",
  "dialer_rate_limit_windows",
] as const

describe("migration add-dialer-foundation — RLS", () => {
  it("habilita RLS e revoga anon/authenticated em todas as 9 tabelas novas", () => {
    const sql = readFileSync(MIGRATION_PATH, "utf-8")

    for (const table of DIALER_TABLES) {
      expect(sql).toContain(
        `ALTER TABLE "public"."${table}" ENABLE ROW LEVEL SECURITY;`,
      )
      expect(sql).toContain(
        `REVOKE ALL ON TABLE "public"."${table}" FROM anon;`,
      )
      expect(sql).toContain(
        `REVOKE ALL ON TABLE "public"."${table}" FROM authenticated;`,
      )
      expect(sql).toContain(
        `GRANT ALL ON TABLE "public"."${table}" TO service_role;`,
      )
    }
  })
})
