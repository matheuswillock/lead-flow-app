-- Add multi-team support to MCP OAuth grants and authorization codes
ALTER TABLE "public"."corretor_studio_team_mcp_oauth_grants"
  ADD COLUMN IF NOT EXISTS "teamIds" uuid[] NOT NULL DEFAULT ARRAY[]::uuid[];

UPDATE "public"."corretor_studio_team_mcp_oauth_grants"
SET "teamIds" = ARRAY["teamId"]
WHERE cardinality("teamIds") = 0;

CREATE INDEX IF NOT EXISTS "corretor_studio_team_mcp_oauth_grants_teamIds_gin_idx"
  ON "public"."corretor_studio_team_mcp_oauth_grants" USING GIN ("teamIds");

ALTER TABLE "public"."corretor_studio_mcp_oauth_codes"
  ADD COLUMN IF NOT EXISTS "teamIds" uuid[] NOT NULL DEFAULT ARRAY[]::uuid[];

UPDATE "public"."corretor_studio_mcp_oauth_codes"
SET "teamIds" = ARRAY["teamId"]
WHERE cardinality("teamIds") = 0;
