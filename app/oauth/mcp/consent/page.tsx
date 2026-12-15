import { Suspense } from "react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { resolveE2eUser } from "@/lib/e2e/resolve-e2e-user";
import { isE2eTestMode } from "@/lib/e2e/is-e2e-test-mode";
import { NO_INDEX_METADATA } from "@/lib/metadata/policies";
import { createSupabaseServer } from "@/lib/supabase/server";
import { McpConsentSkeleton } from "./features/components/McpConsentSkeleton";
import { McpConsentContainer } from "./features/container/McpConsentContainer";
import { McpConsentProvider } from "./features/context/McpConsentContext";
import type { McpInitialSessionUser } from "./features/context/McpConsentHook";

export const metadata: Metadata = {
  ...NO_INDEX_METADATA,
  title: "Autorizar acesso MCP — Corretor Studio",
  description:
    "Revise as permissões solicitadas e escolha os times autorizados para conectar um cliente MCP ao Corretor Studio.",
};

async function resolveConsentSessionUser(): Promise<McpInitialSessionUser | null> {
  if (isE2eTestMode()) {
    const cookieStore = await cookies();
    const e2eUser = await resolveE2eUser((name) => cookieStore.get(name)?.value);
    if (e2eUser) {
      return { supabaseId: e2eUser.id, email: e2eUser.email };
    }
  }

  const supabase = await createSupabaseServer();
  if (!supabase) return null;

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;
  return { supabaseId: user.id, email: user.email ?? null };
}

export default async function McpConsentPage() {
  const initialSessionUser = await resolveConsentSessionUser();

  return (
    <Suspense fallback={<McpConsentSkeleton />}>
      <McpConsentProvider initialSessionUser={initialSessionUser}>
        <McpConsentContainer />
      </McpConsentProvider>
    </Suspense>
  );
}
