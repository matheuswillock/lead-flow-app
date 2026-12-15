-- Add optional leadId relationship to corretor_studio_plan_quotes
ALTER TABLE "corretor_studio_plan_quotes"
  ADD COLUMN IF NOT EXISTS "leadId" UUID;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'corretor_studio_plan_quotes_leadId_fkey'
  ) THEN
    ALTER TABLE "corretor_studio_plan_quotes"
      ADD CONSTRAINT "corretor_studio_plan_quotes_leadId_fkey"
      FOREIGN KEY ("leadId")
      REFERENCES "corretor_studio_leads"("id")
      ON DELETE SET NULL
      ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "corretor_studio_plan_quotes_teamId_leadId_idx"
  ON "corretor_studio_plan_quotes"("teamId", "leadId");
