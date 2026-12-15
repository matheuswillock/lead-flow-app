import type { ProfileResponseDTO } from "@/app/api/v1/profiles/DTO/profileResponseDTO";
import type { TeamSummary } from "@/app/context/TeamContext";
import type { Output } from "@/lib/output";
import { API_CLIENT_BASE } from "@/lib/route-map";
import { createSupabaseBrowser } from "@/lib/supabase/browser";
import { switchMcpAccount } from "../../actions";
import {
  buildOAuthDenyRedirectUrl,
  formatRoleLabel,
  mapTeamSummaryToOption,
} from "../context/mcpConsentHelpers";
import type { McpConsentSubmissionResult, McpUserAccount } from "../context/McpConsentTypes";
import type {
  DenyMcpConsentInput,
  IMcpConsentService,
  McpConsentBootstrapData,
  SubmitMcpConsentInput,
} from "./IMcpConsentService";

export class McpConsentService implements IMcpConsentService {
  async loadConsentBootstrap(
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
      const message =
        profileOutput?.errorMessages?.join(", ") ||
        "Não foi possível carregar os dados da sua conta.";
      throw new Error(message);
    }

    const teamsOutput = (await teamsRes.json().catch(() => null)) as Output | null;
    if (!teamsRes.ok || !teamsOutput?.isValid || !teamsOutput.result) {
      const message =
        teamsOutput?.errorMessages?.join(", ") ||
        "Não foi possível carregar os times da sua conta.";
      throw new Error(message);
    }

    const profile = profileOutput.result as ProfileResponseDTO;
    const teamsPayload = teamsOutput.result as { teams?: TeamSummary[] };
    const rawTeams = Array.isArray(teamsPayload.teams) ? teamsPayload.teams : [];

    const account: McpUserAccount = {
      supabaseId,
      profileId: profile.id,
      fullName: profile.fullName?.trim() || profile.email || fallbackEmail || "Usuário",
      email: profile.email || fallbackEmail || "",
      avatarUrl: profile.profileIconUrl || null,
      roleLabel: formatRoleLabel(profile.role, profile.functions),
    };

    const teams = rawTeams
      .filter((team) => !team.isPending)
      .map((team) => mapTeamSummaryToOption(team));

    return { account, teams };
  }

  async switchAccount(returnPathWithSearch: string): Promise<void> {
    const supabase = createSupabaseBrowser();
    await supabase?.auth.signOut();
    await switchMcpAccount(returnPathWithSearch);
  }

  async submitAuthorization(input: SubmitMcpConsentInput): Promise<McpConsentSubmissionResult> {
    // Ponto de integração com a Fase 1 do MCP (`POST /api/oauth/mcp/authorize`):
    // quando o servidor OAuth 2.1 estiver ativo, este método enviará clientId,
    // allCurrentAndFutureTeams, authorizedTeams e PKCE para obter o `code` e redirecionar.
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
