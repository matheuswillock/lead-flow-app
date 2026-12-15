-- Trilha de auditoria da exclusão de lead pelo MCP (studio_delete_lead).
-- Espelha `enum AuditEntityType` em prisma/schema.prisma.
ALTER TYPE "public"."AuditEntityType" ADD VALUE IF NOT EXISTS 'LEAD';
