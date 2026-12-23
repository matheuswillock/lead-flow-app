"use client";

import { Eye, KeyRound, PenLine } from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/reui/accordion";
import { Badge } from "@/components/reui/badge";
import type { McpScopeDefinition } from "../context/McpConsentTypes";

interface McpConsentPermissionsSectionProps {
  writePermissions: { scopes: McpScopeDefinition[]; operationsCount: number };
  readPermissions: { scopes: McpScopeDefinition[]; operationsCount: number };
}

export function McpConsentPermissionsSection({
  writePermissions,
  readPermissions,
}: McpConsentPermissionsSectionProps) {
  return (
    <>
      <div className="flex flex-col gap-3">
        <p className="text-xs font-medium tracking-wide text-muted-foreground">Conta</p>
        <ul className="flex flex-col gap-2.5">
          <li className="flex items-center gap-3 text-sm font-medium text-foreground">
            <KeyRound aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
            <span>Confirmar sua identidade e fazer login.</span>
          </li>
          <li className="flex items-center gap-3 text-sm font-medium text-foreground">
            <Eye aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
            <span>Ler seus dados de usuário no Corretor Studio.</span>
          </li>
        </ul>
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-xs font-medium tracking-wide text-muted-foreground">Time</p>

        <Accordion type="multiple" className="w-full">
          {writePermissions.scopes.length > 0 ? (
            <AccordionItem value="write" className="border-b-0">
              <AccordionTrigger className="min-h-11 min-w-0 gap-3 rounded-lg px-2 py-2.5 hover:bg-surface-1 hover:no-underline">
                <span className="flex min-w-0 flex-1 items-center gap-3 text-sm font-medium text-foreground">
                  <PenLine aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 leading-snug">Permissões de leitura e escrita</span>
                  <Badge variant="secondary" className="shrink-0 tabular-nums">
                    {writePermissions.operationsCount}
                  </Badge>
                </span>
              </AccordionTrigger>
              <AccordionContent className="px-2 pb-3">
                <ul className="flex flex-col gap-2 rounded-lg border border-border bg-surface-1 p-3">
                  {writePermissions.scopes.map((scope) => (
                    <li key={scope.id} className="flex flex-col gap-0.5">
                      <span className="text-xs font-semibold text-foreground">{scope.title}</span>
                      <span className="text-xs text-muted-foreground">{scope.description}</span>
                    </li>
                  ))}
                </ul>
              </AccordionContent>
            </AccordionItem>
          ) : null}

          {readPermissions.scopes.length > 0 ? (
            <AccordionItem value="read" className="border-b-0">
              <AccordionTrigger className="min-h-11 min-w-0 gap-3 rounded-lg px-2 py-2.5 hover:bg-surface-1 hover:no-underline">
                <span className="flex min-w-0 flex-1 items-center gap-3 text-sm font-medium text-foreground">
                  <Eye aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 leading-snug">Permissões somente leitura</span>
                  <Badge variant="secondary" className="shrink-0 tabular-nums">
                    {readPermissions.operationsCount}
                  </Badge>
                </span>
              </AccordionTrigger>
              <AccordionContent className="px-2 pb-3">
                <ul className="flex flex-col gap-2 rounded-lg border border-border bg-surface-1 p-3">
                  {readPermissions.scopes.map((scope) => (
                    <li key={scope.id} className="flex flex-col gap-0.5">
                      <span className="text-xs font-semibold text-foreground">{scope.title}</span>
                      <span className="text-xs text-muted-foreground">{scope.description}</span>
                    </li>
                  ))}
                </ul>
              </AccordionContent>
            </AccordionItem>
          ) : null}
        </Accordion>
      </div>
    </>
  );
}
