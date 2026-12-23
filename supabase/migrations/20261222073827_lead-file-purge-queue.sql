-- Fila de arquivos de lead a apagar do Storage depois da purga do lead.
-- Sem FK para o lead: a purga o apaga. Só entra caminho que nenhum outro lead usa.
-- Acesso só pelo servidor (Prisma, role postgres): anon e authenticated não leem nem escrevem.

-- CreateTable
CREATE TABLE "corretor_studio_lead_file_purges" (
    "id" UUID NOT NULL,
    "leadId" UUID NOT NULL,
    "bucket" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "nextAttemptAt" TIMESTAMPTZ(6) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "corretor_studio_lead_file_purges_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "corretor_studio_lead_file_purges_nextAttemptAt_idx" ON "corretor_studio_lead_file_purges"("nextAttemptAt");

-- CreateIndex
CREATE UNIQUE INDEX "corretor_studio_lead_file_purges_bucket_path_key" ON "corretor_studio_lead_file_purges"("bucket", "path");

-- RLS ligado e nenhum privilégio para anon nem authenticated (mesmo padrão da lixeira de leads).
ALTER TABLE public.corretor_studio_lead_file_purges ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.corretor_studio_lead_file_purges FROM anon, authenticated;
