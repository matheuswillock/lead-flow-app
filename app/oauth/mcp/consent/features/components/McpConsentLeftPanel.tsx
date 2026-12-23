"use client";

import { ArrowLeftRight, Blocks, LogOut } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/reui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/reui/tooltip";
import { getInitials } from "../context/mcpConsentHelpers";
import type { McpOAuthRequestContext, McpUserAccount } from "../context/McpConsentTypes";

interface McpConsentLeftPanelProps {
  oauth: McpOAuthRequestContext;
  account: McpUserAccount;
  isSwitchingAccount: boolean;
  onSwitchAccount: () => void;
}

export function McpConsentLeftPanel({
  oauth,
  account,
  isSwitchingAccount,
  onSwitchAccount,
}: McpConsentLeftPanelProps) {
  const userInitials = getInitials(account.fullName);

  return (
    <section
      aria-label="Solicitação de conexão MCP"
      className="flex flex-col justify-between gap-8 border-b border-border bg-surface-1 p-6 sm:p-8 lg:border-r lg:border-b-0"
    >
      <div className="flex flex-col gap-5">
        <div className="flex items-center gap-3">
          <div
            aria-hidden="true"
            className="flex size-11 shrink-0 items-center justify-center rounded-full border border-border bg-card text-primary shadow-xs"
          >
            <Blocks className="size-5" />
          </div>

          <ArrowLeftRight
            aria-hidden="true"
            className="size-4 shrink-0 text-muted-foreground"
          />

          <Avatar className="size-11 border border-border">
            {account.avatarUrl ? (
              <AvatarImage src={account.avatarUrl} alt={account.fullName} />
            ) : null}
            <AvatarFallback className="bg-surface-2 text-xs font-semibold text-foreground">
              {userInitials}
            </AvatarFallback>
          </Avatar>
        </div>

        <div className="flex flex-col gap-3">
          <h1 className="break-words text-2xl leading-snug font-semibold tracking-tight text-foreground">
            {oauth.clientName} está solicitando acesso ao MCP do Corretor Studio com sua conta
          </h1>

          <p className="break-words text-sm leading-relaxed text-muted-foreground">
            {oauth.clientHost
              ? `${oauth.clientName} está hospedado em ${oauth.clientHost} e não é verificado pelo Corretor Studio. `
              : `${oauth.clientName} é um cliente externo e não é verificado pelo Corretor Studio. `}
            Revise as permissões solicitadas e escolha quais times ele poderá acessar. Você pode
            revogar o acesso a qualquer momento em Integrações.
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-3.5 shadow-xs">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className="truncate text-sm font-semibold text-foreground">
            {account.fullName}
          </p>
          <p className="truncate text-xs text-muted-foreground">{account.email}</p>
          <p className="truncate text-[11px] text-muted-foreground">{account.roleLabel}</p>
        </div>

        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-11 shrink-0 text-muted-foreground hover:text-foreground"
                aria-label="Trocar de conta"
                disabled={isSwitchingAccount}
                onClick={onSwitchAccount}
              >
                <LogOut />
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              {isSwitchingAccount ? "Saindo da conta..." : "Trocar de conta"}
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </div>
    </section>
  );
}
