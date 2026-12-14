-- RLS da tabela do repasse da recorrência antiga: só o servidor (service_role) lê e grava.
-- Nenhum acesso pelo navegador: a tabela guarda ids de recorrência e erros do provedor.
-- Rollback: DROP POLICY "legacy_recurrence_cutovers_service_role_only" ON "public"."legacy_recurrence_cutovers";

ALTER TABLE "public"."legacy_recurrence_cutovers" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "public"."legacy_recurrence_cutovers" FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE "public"."legacy_recurrence_cutovers" TO service_role;

DROP POLICY IF EXISTS "legacy_recurrence_cutovers_service_role_only" ON "public"."legacy_recurrence_cutovers";
CREATE POLICY "legacy_recurrence_cutovers_service_role_only"
  ON "public"."legacy_recurrence_cutovers"
  FOR ALL TO service_role USING (true) WITH CHECK (true);
