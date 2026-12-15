import type { ProfileResponseDTO } from "@/app/api/v1/profiles/DTO/profileResponseDTO";
import type { TeamSummary } from "@/app/context/TeamContext";
import type { Output } from "@/lib/output";
import { API_CLIENT_BASE } from "@/lib/route-map";
import { createSupabaseBrowser } from "@/lib/supabase/browser";
import { switchMcpAccount } from "../../actions";
import {
  buildGrantedScopeString,
  buildOAuthApproveRedirectUrl,
  buildOAuthDenyRedirectUrl,
  formatRoleLabel,
  mapTeamSummaryToOption,
  normalizeServerMcpScopes,
} from "../context/mcpConsentHelpers";
import type {
  McpConsentSubmissionResult,
  McpOAuthRequestContext,
  McpScopeId,
} from "../context/McpConsentTypes";
import type {
  DenyMcpConsentInput,
  IMcpConsentService,
  McpConsentBootstrapData,
  SubmitMcpConsentInput,
} from "./IMcpConsentService";

interface ServerConsentContextPayload {
  clientName?: string;
  clientId?: string;
  scopes?: string[];
  error?: string;
}

interface ServerConsentApprovePayload {
  code?: string;
  error?: string;
}

export function isPkceOAuthFlow(oauth?: McpOAuthRequestContext): boolean {
  return Boolean(
    oauth &&
      !oauth.isPreviewMode &&
      oauth.redirectUri &&
      oauth.codeChallenge &&
      oauth.codeChallengeMethod === "S256",
  );
}

async function fetchServerOAuthContext(
  oauth?: McpOAuthRequestContext,
): Promise<{ resolvedClientName: string | null; resolvedScopes: McpScopeId[] | null }> {
  if (!isPkceOAuthFlow(oauth) || !oauth) {
    return { resolvedClientName: null, resolvedScopes: null };
  }

  const consentQuery = new URLSearchParams({
    client_id: oauth.clientId,
    redirect_uri: oauth.redirectUri ?? "",
    scope: oauth.requestedScopes.join(" "),
  });

  const response = await fetch(`/api/oauth/mcp/consent?${consentQuery.toString()}`, {
    cache: "no-store",
  });
  const payload = (await response
    .json()
    .catch(() => null)) as ServerConsentContextPayload | null;

  if (!response.ok) {
    throw new Error(
      payload?.error || "Não foi possível validar a solicitação do cliente MCP.",
    );
  }

  return {
    resolvedClientName: payload?.clientName?.trim() || null,
    resolvedScopes: normalizeServerMcpScopes(payload?.scopes),
  };
}

async function fetchProfileAndTeamsFallback(
  supabaseId: string,
  fallbackEmail?: string | null,
): Promise<McpConsentBootstrapData> {
  const [profileRes, teamsRes] = await Promise.all([
    fetch(`${API_CLIENT_BASE}/profiles/${encodeURIComponent(supabaseId)}`, {
      cache: "no-store",
    }),
    fetch(`${API_CLIENT_BASE}/teams`, {
      headers: {
        "x-supabase-user-id": supabaseId,
      },
      cache: "no-store",
    }),
  ]);

  const profileOutput = (await profileRes.json().catch(() => null)) as Output | null;
  if (!profileRes.ok || !profileOutput?.isValid || !profileOutput.result) {
    throw new Error(
      profileOutput?.errorMessages?.join(", ") ||
        "Não foi possível carregar os dados da sua conta.",
    );
  }

  const teamsOutput = (await teamsRes.json().catch(() => null)) as Output | null;
  if (!teamsRes.ok || !teamsOutput?.isValid || !teamsOutput.result) {
    throw new Error(
      teamsOutput?.errorMessages?.join(", ") ||
        "Não foi possível carregar os times da sua conta.",
    );
  }

  const profile = profileOutput.result as ProfileResponseDTO;
  const teamsPayload = teamsOutput.result as { teams?: TeamSummary[] };
  const rawTeams = Array.isArray(teamsPayload.teams) ? teamsPayload.teams : [];

  return {
    account: {
      supabaseId,
      profileId: profile.id,
      fullName: profile.fullName?.trim() || profile.email || fallbackEmail || "Usuário",
      email: profile.email || fallbackEmail || "",
      avatarUrl: profile.profileIconUrl || null,
      roleLabel: formatRoleLabel(profile.role, profile.functions),
    },
    teams: rawTeams
      .filter((team) => !team.isPending)
      .map((team) => mapTeamSummaryToOption(team)),
  };
}

export class McpConsentService implements IMcpConsentService {
  async loadConsentBootstrap(
    supabaseId: string,
    fallbackEmail?: string | null,
    oauth?: McpOAuthRequestContext,
    initialBootstrap?: McpConsentBootstrapData | null,
  ): Promise<McpConsentBootstrapData> {
    const [baseBootstrap, oauthContext] = await Promise.all([
      initialBootstrap
        ? Promise.resolve(initialBootstrap)
        : fetchProfileAndTeamsFallback(supabaseId, fallbackEmail),
      fetchServerOAuthContext(oauth),
    ]);

    return {
      ...baseBootstrap,
      ...oauthContext,
    };
  }

  async switchAccount(returnPathWithSearch: string): Promise<void> {
    const supabase = createSupabaseBrowser();
    await supabase?.auth.signOut();
    await switchMcpAccount(returnPathWithSearch);
  }

  async submitAuthorization(input: SubmitMcpConsentInput): Promise<McpConsentSubmissionResult> {
    if (isPkceOAuthFlow(input.oauth)) {
      const scopeString = buildGrantedScopeString(
        input.authorizedTeams,
        input.oauth.requestedScopes,
      );
      const response = await fetch("/api/oauth/mcp/consent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId: input.oauth.clientId,
          teamIds: input.authorizedTeams.map((team) => team.teamId),
          redirectUri: input.oauth.redirectUri,
          codeChallenge: input.oauth.codeChallenge,
          codeChallengeMethod: input.oauth.codeChallengeMethod,
          scope: scopeString,
          resource: input.oauth.resource || undefined,
        }),
      });

      const payload = (await response
        .json()
        .catch(() => null)) as ServerConsentApprovePayload | null;
      if (!response.ok || !payload?.code) {
        throw new Error(payload?.error || "Não foi possível emitir o código de autorização.");
      }

      const redirectUrl = buildOAuthApproveRedirectUrl(
        input.oauth.redirectUri,
        payload.code,
        input.oauth.state,
      );
      if (!redirectUrl) {
        throw new Error("URI de redirecionamento OAuth inválida.");
      }

      window.location.assign(redirectUrl);

      return {
        decision: "authorized",
        mode: "redirected",
        allCurrentAndFutureTeams: input.allCurrentAndFutureTeams,
        authorizedTeams: input.authorizedTeams,
        redirectUrl,
        decidedAt: new Date().toISOString(),
      };
    }

    return {
      decision: "authorized",
      mode: "awaiting_oauth_backend",
      allCurrentAndFutureTeams: input.allCurrentAndFutureTeams,
      authorizedTeams: input.authorizedTeams,
      redirectUrl: null,
      decidedAt: new Date().toISOString(),
    };
  }

  async denyAuthorization(input: DenyMcpConsentInput): Promise<McpConsentSubmissionResult> {
    const denyRedirectUrl = buildOAuthDenyRedirectUrl(input.oauth);
    const fallbackAppUrl = `/${encodeURIComponent(input.supabaseId)}/integrations`;
    const targetUrl = denyRedirectUrl ?? fallbackAppUrl;

    window.location.assign(targetUrl);

    return {
      decision: "denied",
      mode: "redirected",
      allCurrentAndFutureTeams: false,
      authorizedTeams: [],
      redirectUrl: targetUrl,
      decidedAt: new Date().toISOString(),
    };
  }
}

export const mcpConsentService: IMcpConsentService = new McpConsentService();
