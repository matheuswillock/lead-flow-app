CREATE TABLE IF NOT EXISTS "public"."corretor_studio_public_schedule_rsvp_links" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "scheduleId" UUID NOT NULL,
  "attendeeEmail" TEXT NOT NULL,
  "attendeeName" TEXT,
  "tokenHash" TEXT NOT NULL,
  "responseStatus" VARCHAR(9),
  "responseUpdatedAt" TIMESTAMPTZ(6),
  "expiresAt" TIMESTAMPTZ(6) NOT NULL,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "corretor_studio_public_schedule_rsvp_links_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "corretor_studio_public_schedule_rsvp_links_scheduleId_fkey"
    FOREIGN KEY ("scheduleId") REFERENCES "public"."corretor_studio_leads_schedule"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "corretor_studio_public_schedule_rsvp_links_tokenHash_key"
  ON "public"."corretor_studio_public_schedule_rsvp_links"("tokenHash");
CREATE UNIQUE INDEX IF NOT EXISTS "corretor_studio_public_schedule_rsvp_links_scheduleId_attendeeEmail_key"
  ON "public"."corretor_studio_public_schedule_rsvp_links"("scheduleId", "attendeeEmail");
CREATE INDEX IF NOT EXISTS "corretor_studio_public_schedule_rsvp_links_scheduleId_expiresAt_idx"
  ON "public"."corretor_studio_public_schedule_rsvp_links"("scheduleId", "expiresAt");

CREATE TABLE IF NOT EXISTS "public"."corretor_studio_public_schedule_event_outbox" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "scheduleId" UUID NOT NULL,
  "rsvpLinkId" UUID,
  "eventType" TEXT NOT NULL,
  "idempotencyKey" VARCHAR(255) NOT NULL,
  "payload" JSONB NOT NULL,
  "status" VARCHAR(24) NOT NULL DEFAULT 'pending',
  "attemptCount" INTEGER NOT NULL DEFAULT 0,
  "nextAttemptAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastError" TEXT,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "corretor_studio_public_schedule_event_outbox_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "corretor_studio_public_schedule_event_outbox_scheduleId_fkey"
    FOREIGN KEY ("scheduleId") REFERENCES "public"."corretor_studio_leads_schedule"("id")
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "corretor_studio_public_schedule_event_outbox_rsvpLinkId_fkey"
    FOREIGN KEY ("rsvpLinkId") REFERENCES "public"."corretor_studio_public_schedule_rsvp_links"("id")
    ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "corretor_studio_public_schedule_event_outbox_idempotencyKey_key"
  ON "public"."corretor_studio_public_schedule_event_outbox"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "corretor_studio_public_schedule_event_outbox_status_nextAttemptAt_idx"
  ON "public"."corretor_studio_public_schedule_event_outbox"("status", "nextAttemptAt");
CREATE INDEX IF NOT EXISTS "corretor_studio_public_schedule_event_outbox_scheduleId_createdAt_idx"
  ON "public"."corretor_studio_public_schedule_event_outbox"("scheduleId", "createdAt" DESC);
