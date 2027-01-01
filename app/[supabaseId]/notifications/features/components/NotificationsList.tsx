"use client";

import Link from "next/link";
import { Check, CircleAlert, ExternalLink, Mail, Trash2 } from "lucide-react";
import { Badge } from "@/components/reui/badge";
import { Button } from "@/components/reui/button";
import { Checkbox } from "@/components/reui/checkbox";
import { Spinner } from "@/components/ui/spinner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/reui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/reui/tooltip";
import { cn } from "@/lib/utils";
import {
  buildNotificationPath,
  getMeetingLink,
  hasLeadNotificationLink,
  hasStudioDomainDnsLink,
} from "@/lib/notifications/build-notification-url";
import { isUrgentNotificationType } from "@/lib/notifications/notification-list-filter";
import { formatIntimezone } from "@/lib/dates";
import {
  LEAD_DELETION_BURST_BADGE_LABEL,
  LEAD_DELETION_BURST_LINK_LABEL,
} from "@/lib/leads/lead-deletion-copy";
import type { NotificationItem } from "../context/NotificationsTypes";

type NotificationsListProps = {
  rows: NotificationItem[];
  supabaseId: string;
  tz: string;
  selectedSet: Set<string>;
  allPageSelected: boolean;
  somePageSelected: boolean;
  isMutating: boolean;
  isLoading?: boolean;
  loadingLabel?: string;
  onToggleSelectAll: () => void;
  onToggleSelectRow: (id: string) => void;
  onSetReadState: (id: string, isRead: boolean) => void;
  onDeleteOne: (id: string) => void;
};

function formatCreatedAt(value: string, tz: string) {
  try {
    return formatIntimezone(new Date(value), "dd/MM/yyyy HH:mm", tz);
  } catch {
    return value;
  }
}

function getMetadataString(notification: NotificationItem, key: "leadCode" | "sdrName" | "event") {
  const metadata = notification.metadata;
  if (!metadata || typeof metadata !== "object") return null;
  const value = metadata[key];
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function getGoogleNotificationBadge(notification: NotificationItem) {
  const event = getMetadataString(notification, "event");
  if (event === "GOOGLE_CONNECTED") {
    return {
      label: "Google conectado",
      className:
        "border-[var(--semantic-success-border)] bg-[var(--semantic-success-surface)] text-foreground",
    };
  }

  if (event === "GOOGLE_DISCONNECTED") {
    return {
      label: "Google desconectado",
      className:
        "border-[var(--semantic-danger-border)] bg-[var(--semantic-danger-surface)] text-foreground",
    };
  }

  return null;
}

function resolveNotificationTargets(notification: NotificationItem, supabaseId: string) {
  const leadCode = getMetadataString(notification, "leadCode");
  const scheduleShareUrl = getMeetingLink(notification.metadata);
  const leadHref = buildNotificationPath({
    supabaseId,
    type: notification.type,
    metadata: notification.metadata,
  });
  const canOpenLead =
    hasLeadNotificationLink(notification.type, notification.metadata) &&
    Boolean(leadCode) &&
    !leadHref.startsWith("http");
  const canFixDns = hasStudioDomainDnsLink(notification.type, notification.metadata);
  const isMeetingDigestFallback =
    notification.type === "MEETING_FOLLOW_UP_DIGEST" && !canOpenLead && !leadHref.startsWith("http");
  const isDeletedLeadsBurst = notification.type === "LEAD_DELETION_BURST";

  return {
    leadHref,
    scheduleShareUrl,
    canOpenLead,
    canFixDns,
    isMeetingDigestFallback,
    isDeletedLeadsBurst,
  };
}

function NotificationDestinationLinks({
  notification,
  supabaseId,
}: {
  notification: NotificationItem;
  supabaseId: string;
}) {
  const {
    leadHref,
    scheduleShareUrl,
    canOpenLead,
    canFixDns,
    isMeetingDigestFallback,
    isDeletedLeadsBurst,
  } = resolveNotificationTargets(notification, supabaseId);

  if (!canFixDns && !canOpenLead && !scheduleShareUrl && !isMeetingDigestFallback && !isDeletedLeadsBurst) {
    return <span className="text-xs text-muted-foreground">—</span>;
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      {isDeletedLeadsBurst ? (
        <Link
          href={leadHref}
          className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring max-md:min-h-11 max-md:min-w-11"
        >
          {LEAD_DELETION_BURST_LINK_LABEL}
          <ExternalLink className="size-3.5" aria-hidden />
        </Link>
      ) : null}

      {canFixDns ? (
        <Link
          href={leadHref}
          className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring max-md:min-h-11 max-md:min-w-11"
        >
          Corrigir DNS
          <ExternalLink className="size-3.5" aria-hidden />
        </Link>
      ) : null}

      {canOpenLead ? (
        <Link
          href={leadHref}
          className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring max-md:min-h-11 max-md:min-w-11"
        >
          Abrir lead
          <ExternalLink className="size-3.5" aria-hidden />
        </Link>
      ) : null}

      {isMeetingDigestFallback ? (
        <Link
          href={leadHref}
          className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring max-md:min-h-11 max-md:min-w-11"
        >
          Abrir quadro
          <ExternalLink className="size-3.5" aria-hidden />
        </Link>
      ) : null}

      {scheduleShareUrl ? (
        <a
          href={scheduleShareUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring max-md:min-h-11 max-md:min-w-11"
        >
          Abrir agendamento
          <ExternalLink className="size-3.5" aria-hidden />
        </a>
      ) : null}
    </div>
  );
}

function NotificationBadges({ notification }: { notification: NotificationItem }) {
  const isUrgent = isUrgentNotificationType(notification.type);
  const isDeletedLeadsBurst = notification.type === "LEAD_DELETION_BURST";
  const googleBadge = getGoogleNotificationBadge(notification);

  return (
    <>
      {!notification.isRead ? (
        <span
          className="inline-block size-2 shrink-0 rounded-full bg-primary"
          title="Não vista"
          aria-label="Não vista"
        />
      ) : null}
      {isDeletedLeadsBurst ? (
        <Badge variant="outline" className="gap-1 text-foreground">
          <Trash2 className="size-3.5" aria-hidden />
          {LEAD_DELETION_BURST_BADGE_LABEL}
        </Badge>
      ) : null}
      {isUrgent ? (
        <Badge
          variant="outline"
          className="gap-1 border-[var(--semantic-warning-border)] bg-[var(--semantic-warning-surface)] text-foreground"
        >
          <CircleAlert className="size-3.5" aria-hidden />
          Urgente
        </Badge>
      ) : null}
      {googleBadge ? (
        <Badge variant="outline" className={cn("gap-1", googleBadge.className)}>
          <Mail className="size-3.5" aria-hidden />
          {googleBadge.label}
        </Badge>
      ) : null}
    </>
  );
}

function getReadToggle(notification: NotificationItem) {
  return notification.isRead
    ? { Icon: Mail, label: "Marcar como não vista", ariaLabel: "Marcar notificação como não vista" }
    : { Icon: Check, label: "Marcar como vista", ariaLabel: "Marcar notificação como vista" };
}

function MobileTouchCheckbox({
  checked,
  onCheckedChange,
  ariaLabel,
}: {
  checked: boolean | "indeterminate";
  onCheckedChange: () => void;
  ariaLabel: string;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked === "indeterminate" ? "mixed" : checked}
      aria-label={ariaLabel}
      onClick={onCheckedChange}
      className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
    >
      <span
        className={cn(
          "flex size-4 items-center justify-center rounded-sm border border-primary shadow",
          checked && "bg-primary text-primary-foreground",
        )}
      >
        {checked === "indeterminate" ? (
          <span className="h-0.5 w-2 bg-current" />
        ) : checked ? (
          <Check className="size-3.5" aria-hidden />
        ) : null}
      </span>
    </button>
  );
}

export function NotificationsList({
  rows,
  supabaseId,
  tz,
  selectedSet,
  allPageSelected,
  somePageSelected,
  isMutating,
  isLoading = false,
  loadingLabel = "Atualizando notificações...",
  onToggleSelectAll,
  onToggleSelectRow,
  onSetReadState,
  onDeleteOne,
}: NotificationsListProps) {
  return (
    <div className="relative">
      <div className="hidden rounded-md border border-border md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-12 pl-4">
                <Checkbox
                  checked={allPageSelected ? true : somePageSelected ? "indeterminate" : false}
                  onCheckedChange={onToggleSelectAll}
                  aria-label="Selecionar todas as notificações desta página"
                />
              </TableHead>
              <TableHead>Notificação</TableHead>
              <TableHead className="w-44">Destino</TableHead>
              <TableHead className="w-28 pr-4 text-right">Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((notification) => {
              const isSelected = selectedSet.has(notification.id);
              const readToggle = getReadToggle(notification);
              const sdrName =
                notification.type === "LEAD_TRANSFER_ACTIVATED"
                  ? getMetadataString(notification, "sdrName")
                  : null;
              const actorName =
                notification.actor?.fullName || notification.actor?.email || "Sistema";

              return (
                <TableRow
                  key={notification.id}
                  data-state={isSelected ? "selected" : undefined}
                  className={cn(!notification.isRead && "bg-primary/5")}
                >
                  <TableCell className="pl-4 pt-3.5 align-top">
                    <Checkbox
                      checked={isSelected}
                      onCheckedChange={() => onToggleSelectRow(notification.id)}
                      aria-label={`Selecionar notificação: ${notification.message}`}
                    />
                  </TableCell>
                  <TableCell className="py-3">
                    <div className="flex flex-col gap-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <NotificationBadges notification={notification} />
                        <span
                          className={cn(
                            "text-sm leading-snug",
                            notification.isRead
                              ? "text-muted-foreground"
                              : "font-medium text-foreground",
                          )}
                        >
                          {notification.message}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground tabular-nums">
                        <span>
                          {actorName} · {formatCreatedAt(notification.createdAt, tz)}
                        </span>
                        {sdrName ? <span>· SDR: {sdrName}</span> : null}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="py-3">
                    <NotificationDestinationLinks notification={notification} supabaseId={supabaseId} />
                  </TableCell>
                  <TableCell className="py-3 pr-4 text-right">
                    <div className="inline-flex items-center justify-end gap-1">
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-8 max-lg:size-11"
                            aria-label={readToggle.ariaLabel}
                            disabled={isMutating}
                            onClick={() => onSetReadState(notification.id, !notification.isRead)}
                          >
                            <readToggle.Icon className="size-4" aria-hidden />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>{readToggle.label}</TooltipContent>
                      </Tooltip>

                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-8 max-lg:size-11 text-muted-foreground hover:text-destructive"
                            aria-label="Apagar notificação"
                            disabled={isMutating}
                            onClick={() => onDeleteOne(notification.id)}
                          >
                            <Trash2 className="size-4" aria-hidden />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>Apagar notificação</TooltipContent>
                      </Tooltip>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      <div className="divide-y divide-border rounded-md border border-border md:hidden">
        <div className="flex items-center gap-1 px-2 py-1">
          <MobileTouchCheckbox
            checked={allPageSelected ? true : somePageSelected ? "indeterminate" : false}
            onCheckedChange={onToggleSelectAll}
            ariaLabel="Selecionar todas as notificações desta página"
          />
          <span className="text-xs font-medium text-muted-foreground">Selecionar página</span>
        </div>

        {rows.map((notification) => {
          const isSelected = selectedSet.has(notification.id);
          const readToggle = getReadToggle(notification);
          const sdrName =
            notification.type === "LEAD_TRANSFER_ACTIVATED"
              ? getMetadataString(notification, "sdrName")
              : null;
          const actorName =
            notification.actor?.fullName || notification.actor?.email || "Sistema";

          return (
            <div
              key={notification.id}
              className={cn(
                "flex items-start gap-2 px-2 py-3",
                !notification.isRead && "bg-primary/5",
              )}
            >
              <MobileTouchCheckbox
                checked={isSelected}
                onCheckedChange={() => onToggleSelectRow(notification.id)}
                ariaLabel={`Selecionar notificação: ${notification.message}`}
              />

              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <NotificationBadges notification={notification} />
                </div>

                <p
                  className={cn(
                    "text-sm leading-snug break-words",
                    notification.isRead ? "text-muted-foreground" : "font-medium text-foreground",
                  )}
                >
                  {notification.message}
                </p>

                {sdrName ? <p className="text-xs text-muted-foreground">SDR: {sdrName}</p> : null}

                <p className="text-xs text-muted-foreground tabular-nums">
                  {actorName} · {formatCreatedAt(notification.createdAt, tz)}
                </p>

                <NotificationDestinationLinks notification={notification} supabaseId={supabaseId} />
              </div>

              <div className="flex shrink-0 flex-col gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-11"
                  aria-label={readToggle.ariaLabel}
                  disabled={isMutating}
                  onClick={() => onSetReadState(notification.id, !notification.isRead)}
                >
                  <readToggle.Icon className="size-4" aria-hidden />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-11 text-muted-foreground hover:text-destructive"
                  aria-label="Apagar notificação"
                  disabled={isMutating}
                  onClick={() => onDeleteOne(notification.id)}
                >
                  <Trash2 className="size-4" aria-hidden />
                </Button>
              </div>
            </div>
          );
        })}
      </div>

      {isLoading ? (
        <div
          role="status"
          aria-live="polite"
          className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 rounded-md bg-background/80 backdrop-blur-xs"
        >
          <Spinner className="size-5 opacity-60" />
          <span className="text-sm text-muted-foreground">{loadingLabel}</span>
        </div>
      ) : null}
    </div>
  );
}
