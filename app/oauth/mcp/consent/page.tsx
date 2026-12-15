import { Suspense } from "react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { getAuthenticatedLayoutBootstrapData } from "@/lib/bootstrap/getAuthenticatedLayoutBootstrapData";
import { resolveE2eUser } from "@/lib/e2e/resolve-e2e-user";
import { isE2eTestMode } from "@/lib/e2e/is-e2e-test-mode";
import { NO_INDEX_METADATA } from "@/lib/metadata/policies";
import { createSupabaseServer } from "@/lib/supabase/server";
import { McpConsentSkeleton } from "./features/components/McpConsentSkeleton";
import { McpConsentContainer } from "./features/container/McpConsentContainer";
import { McpConsentProvider } from "./features/context/McpConsentContext";
import type { McpInitialSessionUser } from "./features/context/McpConsentHook";
import { formatRoleLabel, mapTeamSummaryToOption } from "./features/context/mcpConsentHelpers";
import type { McpConsentBootstrapData } from "./features/services/IMcpConsentService";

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

async function resolveConsentBootstrap(
  sessionUser: McpInitialSessionUser | null,
): Promise<McpConsentBootstrapData | null> {
  if (!sessionUser) return null;

  const layoutBootstrap = await getAuthenticatedLayoutBootstrapData(sessionUser.supabaseId);
  if (!layoutBootstrap?.user) return null;

  const { user, teams } = layoutBootstrap;
  const rawTeams = Array.isArray(teams) ? teams : [];

  return {
    account: {
      supabaseId: sessionUser.supabaseId,
      profileId: user.id,
      fullName: user.fullName?.trim() || user.email || sessionUser.email || "Usuário",
      email: user.email || sessionUser.email || "",
      avatarUrl: user.profileIconUrl || null,
      roleLabel: formatRoleLabel(user.role, user.functions),
    },
    teams: rawTeams
      .filter((team) => !team.isPending)
      .map((team) => mapTeamSummaryToOption(team)),
  };
}

export default async function McpConsentPage() {
  const initialSessionUser = await resolveConsentSessionUser();
  const initialBootstrap = await resolveConsentBootstrap(initialSessionUser);

  return (
    <Suspense fallback={<McpConsentSkeleton />}>
      <McpConsentProvider
        initialSessionUser={initialSessionUser}
        initialBootstrap={initialBootstrap}
      >
        <McpConsentContainer />
      </McpConsentProvider>
    </Suspense>
  );
}
