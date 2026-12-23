"use client";

import Link from "next/link";
import { RefreshCw, ShieldAlert } from "lucide-react";
import { Button } from "@/components/reui/button";
import { Card } from "@/components/reui/card";
import { McpConsentLeftPanel } from "../components/McpConsentLeftPanel";
import { McpConsentRightPanel } from "../components/McpConsentRightPanel";
import { McpConsentSkeleton } from "../components/McpConsentSkeleton";
import { useMcpConsentContext } from "../context/McpConsentContext";

export function McpConsentContainer() {
  const {
    oauth,
    account,
    teams,
    accessibleTeams,
    filteredTeams,
    configureFilteredTeams,
    authorizations,
    authorizedTeams,
    allCurrentAndFutureTeams,
    panelView,
    configureFocusTeam,
    draftAllTeams,
    draftSelectedTeamIds,
    draftScopes,
    configureSearchQuery,
    setConfigureSearchQuery,
    hasConfigureChanges,
    isConfigureValid,
    writePermissions,
    readPermissions,
    searchQuery,
    setSearchQuery,
    isLoading,
    loadError,
    isSubmitting,
    isSwitchingAccount,
    submissionResult,
    canAuthorize,
    handleToggleAllTeamsQuick,
    handleToggleTeam,
    handleOpenConfigure,
    handleBackFromConfigure,
    handleToggleDraftAllTeams,
    handleToggleDraftTeam,
    handleToggleDraftScope,
    handleApplyDraftScopePreset,
    handleSaveConfigure,
    handleRevokeAllFromConfigure,
    handleSwitchAccount,
    handleAuthorize,
    handleDeny,
    handleResetDecision,
    handleRetryLoad,
  } = useMcpConsentContext();

  if (isLoading) {
    return <McpConsentSkeleton />;
  }

  if (loadError || !account) {
    return (
      <main className="flex min-h-svh w-full items-center justify-center bg-background p-4 sm:p-6 md:p-10">
        <Card className="w-full max-w-lg rounded-2xl border-border bg-card p-6 shadow-sm sm:p-8">
          <div className="flex flex-col items-start gap-4">
            <div
              aria-hidden="true"
              className="flex size-11 items-center justify-center rounded-xl border border-semantic-danger-border bg-semantic-danger-surface text-semantic-danger"
            >
              <ShieldAlert className="size-5" />
            </div>
            <div className="flex flex-col gap-1.5">
              <h1 className="text-xl font-semibold tracking-tight text-foreground">
                Não foi possível carregar a autorização
              </h1>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {loadError ||
                  "Sua sessão não está ativa no momento. Entre novamente para revisar e autorizar a conexão MCP."}
              </p>
            </div>
            <div className="flex w-full flex-col gap-2.5 sm:flex-row">
              <Button
                type="button"
                variant="default"
                className="min-h-11 flex-1 rounded-2xl"
                onClick={handleRetryLoad}
              >
                <RefreshCw data-icon="inline-start" />
                Tentar novamente
              </Button>
              <Button asChild variant="outline" className="min-h-11 flex-1">
                <Link href="/sign-in?next=%2Foauth%2Fmcp%2Fconsent">Ir para o login</Link>
              </Button>
            </div>
          </div>
        </Card>
      </main>
    );
  }

  return (
    <main className="flex min-h-svh w-full items-center justify-center bg-background p-4 sm:p-6 md:p-10">
      <Card className="w-full max-w-5xl overflow-hidden rounded-2xl border-border bg-card p-0 shadow-sm">
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
          <McpConsentLeftPanel
            oauth={oauth}
            account={account}
            isSwitchingAccount={isSwitchingAccount}
            onSwitchAccount={handleSwitchAccount}
          />

          <McpConsentRightPanel
            oauth={oauth}
            teams={teams}
            accessibleTeams={accessibleTeams}
            filteredTeams={filteredTeams}
            configureFilteredTeams={configureFilteredTeams}
            authorizations={authorizations}
            authorizedTeams={authorizedTeams}
            allCurrentAndFutureTeams={allCurrentAndFutureTeams}
            panelView={panelView}
            configureFocusTeam={configureFocusTeam}
            draftAllTeams={draftAllTeams}
            draftSelectedTeamIds={draftSelectedTeamIds}
            draftScopes={draftScopes}
            configureSearchQuery={configureSearchQuery}
            onConfigureSearchQueryChange={setConfigureSearchQuery}
            hasConfigureChanges={hasConfigureChanges}
            isConfigureValid={isConfigureValid}
            writePermissions={writePermissions}
            readPermissions={readPermissions}
            searchQuery={searchQuery}
            onSearchQueryChange={setSearchQuery}
            onToggleAllTeamsQuick={handleToggleAllTeamsQuick}
            onToggleTeam={handleToggleTeam}
            onOpenConfigure={handleOpenConfigure}
            onBackFromConfigure={handleBackFromConfigure}
            onToggleDraftAllTeams={handleToggleDraftAllTeams}
            onToggleDraftTeam={handleToggleDraftTeam}
            onToggleDraftScope={handleToggleDraftScope}
            onApplyDraftScopePreset={handleApplyDraftScopePreset}
            onRevokeAllFromConfigure={handleRevokeAllFromConfigure}
            onSaveConfigure={handleSaveConfigure}
            onAuthorize={handleAuthorize}
            onDeny={handleDeny}
            onResetDecision={handleResetDecision}
            canAuthorize={canAuthorize}
            isSubmitting={isSubmitting}
            submissionResult={submissionResult}
          />
        </div>
      </Card>
    </main>
  );
}
