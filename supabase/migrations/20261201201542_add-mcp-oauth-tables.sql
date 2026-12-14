-- Create MCP OAuth 2.1 tables for Corretor Studio MCP
CREATE TABLE IF NOT EXISTS "public"."corretor_studio_mcp_oauth_clients" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "clientId" text NOT NULL,
  "clientSecret" text,
  "name" text NOT NULL,
  "redirectUris" text[] NOT NULL,
  "createdAt" timestamptz(6) NOT NULL DEFAULT now(),
  "updatedAt" timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "corretor_studio_mcp_oauth_clients_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "corretor_studio_mcp_oauth_clients_clientId_key"
  ON "public"."corretor_studio_mcp_oauth_clients" ("clientId");

CREATE TABLE IF NOT EXISTS "public"."corretor_studio_team_mcp_oauth_grants" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "teamId" uuid NOT NULL,
  "profileId" uuid NOT NULL,
  "clientId" text NOT NULL,
  "resource" text,
  "scopes" text[] NOT NULL,
  "refreshTokenHash" text,
  "revokedAt" timestamptz(6),
  "lastUsedAt" timestamptz(6),
  "createdAt" timestamptz(6) NOT NULL DEFAULT now(),
  "updatedAt" timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "corretor_studio_team_mcp_oauth_grants_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "corretor_studio_team_mcp_oauth_grants_teamId_fkey"
    FOREIGN KEY ("teamId") REFERENCES "public"."corretor_studio_teams"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "corretor_studio_team_mcp_oauth_grants_profileId_fkey"
    FOREIGN KEY ("profileId") REFERENCES "public"."corretor_studio_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "corretor_studio_team_mcp_oauth_grants_clientId_fkey"
    FOREIGN KEY ("clientId") REFERENCES "public"."corretor_studio_mcp_oauth_clients"("clientId") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "corretor_studio_team_mcp_oauth_grants_teamId_profileId_clientId_key"
  ON "public"."corretor_studio_team_mcp_oauth_grants" ("teamId", "profileId", "clientId");

CREATE INDEX IF NOT EXISTS "corretor_studio_team_mcp_oauth_grants_profileId_idx"
  ON "public"."corretor_studio_team_mcp_oauth_grants" ("profileId");

CREATE INDEX IF NOT EXISTS "corretor_studio_team_mcp_oauth_grants_teamId_idx"
  ON "public"."corretor_studio_team_mcp_oauth_grants" ("teamId");

CREATE INDEX IF NOT EXISTS "corretor_studio_team_mcp_oauth_grants_refreshTokenHash_idx"
  ON "public"."corretor_studio_team_mcp_oauth_grants" ("refreshTokenHash");

CREATE TABLE IF NOT EXISTS "public"."corretor_studio_mcp_oauth_codes" (
  "id" uuid NOT NULL DEFAULT gen_random_uuid(),
  "codeHash" text NOT NULL,
  "clientId" text NOT NULL,
  "profileId" uuid NOT NULL,
  "teamId" uuid NOT NULL,
  "redirectUri" text NOT NULL,
  "resource" text,
  "codeChallenge" text NOT NULL,
  "scopes" text[] NOT NULL,
  "expiresAt" timestamptz(6) NOT NULL,
  "consumedAt" timestamptz(6),
  "createdAt" timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT "corretor_studio_mcp_oauth_codes_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "corretor_studio_mcp_oauth_codes_teamId_fkey"
    FOREIGN KEY ("teamId") REFERENCES "public"."corretor_studio_teams"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "corretor_studio_mcp_oauth_codes_profileId_fkey"
    FOREIGN KEY ("profileId") REFERENCES "public"."corretor_studio_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "corretor_studio_mcp_oauth_codes_clientId_fkey"
    FOREIGN KEY ("clientId") REFERENCES "public"."corretor_studio_mcp_oauth_clients"("clientId") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "corretor_studio_mcp_oauth_codes_codeHash_key"
  ON "public"."corretor_studio_mcp_oauth_codes" ("codeHash");

CREATE INDEX IF NOT EXISTS "corretor_studio_mcp_oauth_codes_expiresAt_idx"
  ON "public"."corretor_studio_mcp_oauth_codes" ("expiresAt");

CREATE INDEX IF NOT EXISTS "corretor_studio_mcp_oauth_codes_profileId_idx"
  ON "public"."corretor_studio_mcp_oauth_codes" ("profileId");
