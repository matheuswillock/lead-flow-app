"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { Bell, CheckCheck, CircleAlert, RefreshCw, Settings } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/reui/alert";
import { Button } from "@/components/reui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/reui/empty";
import { Skeleton } from "@/components/reui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { TooltipProvider } from "@/components/reui/tooltip";
import { toast } from "@/components/smoothui/toast";
import { toUserToastMessage } from "@/lib/ui/to-user-toast-message";
import { useTeamContext } from "@/app/context/TeamContext";
import { useUser } from "@/app/context/UserContext";
import { useTimezone } from "@/app/context/TimezoneContext";
import type { NotificationItem } from "../context/NotificationsTypes";
import { useNotifications } from "../context/NotificationsHook";
import type { NotificationListFilter } from "@/lib/notifications/notification-list-filter";
import { NotificationsFilter } from "../components/NotificationsFilter";
import { NotificationsList } from "../components/NotificationsList";
import { NotificationsPagination } from "../components/NotificationsPagination";
import {
  NotificationsBatchDeleteDialog,
  NotificationsSelectionBar,
} from "../components/NotificationsSelectionBar";
import { NotificationsSettingsSheet } from "../components/NotificationsSettingsSheet";

const DEFAULT_PAGE_SIZE = 20;

const EMPTY_COPY: Record<NotificationListFilter, { title: string; description: string }> = {
  all: {
    title: "Nenhuma notificação",
    description: "Você não tem notificações até o momento.",
  },
  unread: {
    title: "Nenhuma notificação não vista",
    description: "Você já viu todas as suas notificações.",
  },
  urgent: {
    title: "Nenhuma notificação urgente",
    description: "Nada precisa da sua ação agora.",
  },
};

function getReadStateToast(count: number, isRead: boolean) {
  const state = isRead ? "vista" : "não vista";
  return count === 1
    ? `Notificação marcada como ${state}.`
    : `${count} notificações marcadas como ${state}s.`;
}

function getSubtitle(filter: NotificationListFilter, total: number, unreadCount: number) {
  const noun = total === 1 ? "notificação" : "notificações";
  const unread = `${unreadCount} não ${unreadCount === 1 ? "vista" : "vistas"}`;
  if (filter === "unread") return unread;
  if (filter === "urgent") return `${total} ${noun} ${total === 1 ? "urgente" : "urgentes"} · ${unread} no total`;
  return total > 0 ? `${total} ${noun} · ${unread}` : "Sem notificações no momento";
}

export function NotificationsContainer() {
  const params = useParams();
  const supabaseId = params.supabaseId as string;
  const { activeTeamId } = useTeamContext();
  const { user } = useUser();
  const { tz } = useTimezone();
  const {
    unreadCount,
    realtimeRevision,
    listNotificationsPage,
    markAllAsRead,
    setSelectedReadState,
    deleteNotifications,
  } = useNotifications();

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [filter, setFilter] = useState<NotificationListFilter>("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(DEFAULT_PAGE_SIZE);
  const [rows, setRows] = useState<NotificationItem[]>([]);
  const [total, setTotal] = useState(0);
  const [isLoadingPage, setIsLoadingPage] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isMutating, setIsMutating] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [batchDeleteDialogOpen, setBatchDeleteDialogOpen] = useState(false);

  const requestCounterRef = useRef(0);

  const fetchPage = useCallback(
    async (targetPage: number, targetPageSize: number) => {
      if (!supabaseId || !activeTeamId || !user?.id) {
        setRows([]);
        setTotal(0);
        setIsLoadingPage(false);
        return;
      }

      const requestId = ++requestCounterRef.current;
      setIsLoadingPage(true);
      setPageError(null);

      try {
        const result = await listNotificationsPage({
          limit: targetPageSize,
          offset: (targetPage - 1) * targetPageSize,
          filter,
        });

        if (requestCounterRef.current !== requestId) return;

        const nextTotal = result.total ?? 0;
        const maxPage = Math.max(1, Math.ceil(nextTotal / targetPageSize));
        if (targetPage > maxPage && nextTotal > 0) {
          setPage(maxPage);
          return;
        }

        const nextRows = result.notifications ?? [];
        setRows(nextRows);
        setTotal(nextTotal);
        setSelectedIds((prev) => prev.filter((id) => nextRows.some((item) => item.id === id)));
      } catch (err) {
        if (requestCounterRef.current !== requestId) return;
        setPageError(toUserToastMessage(err));
      } finally {
        if (requestCounterRef.current === requestId) {
          setIsLoadingPage(false);
        }
      }
    },
    [supabaseId, activeTeamId, user?.id, listNotificationsPage, filter],
  );

  useEffect(() => {
    void fetchPage(page, pageSize);
  }, [fetchPage, page, pageSize, realtimeRevision]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const allPageSelected = rows.length > 0 && rows.every((item) => selectedSet.has(item.id));
  const somePageSelected = rows.some((item) => selectedSet.has(item.id)) && !allPageSelected;
  const selectedUnreadCount = useMemo(
    () => rows.filter((item) => selectedSet.has(item.id) && !item.isRead).length,
    [rows, selectedSet],
  );

  const toggleSelectAllOnPage = useCallback(() => {
    setSelectedIds((prev) =>
      allPageSelected && prev.length > 0 ? [] : rows.map((item) => item.id),
    );
  }, [allPageSelected, rows]);

  const toggleSelectRow = useCallback((id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }, []);

  const handleFilterChange = useCallback((nextFilter: NotificationListFilter) => {
    setSelectedIds([]);
    setPage(1);
    setFilter(nextFilter);
  }, []);

  const handlePageSizeChange = useCallback((nextValue: string) => {
    const parsed = Number(nextValue);
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    setSelectedIds([]);
    setPage(1);
    setPageSize(parsed);
  }, []);

  const handlePageChange = useCallback(
    (nextPage: number) => {
      const clamped = Math.max(1, Math.min(nextPage, totalPages));
      if (clamped === page) return;
      setSelectedIds([]);
      setPage(clamped);
    },
    [page, totalPages],
  );

  const handleMarkAllAsRead = useCallback(async () => {
    if (isMutating || unreadCount === 0) return;
    setIsMutating(true);
    try {
      await markAllAsRead();
      const nowIso = new Date().toISOString();
      setRows((prev) =>
        prev.map((item) => ({ ...item, isRead: true, readAt: item.readAt || nowIso })),
      );
      toast.success("Todas as notificações foram marcadas como vistas.");
      if (filter === "unread") await fetchPage(1, pageSize);
    } catch (err) {
      toast.error(toUserToastMessage(err));
    } finally {
      setIsMutating(false);
    }
  }, [isMutating, unreadCount, markAllAsRead, filter, fetchPage, pageSize]);

  const handleSetReadState = useCallback(
    async (ids: string[], isRead: boolean) => {
      if (isMutating || ids.length === 0) return;
      setIsMutating(true);
      try {
        const markedCount = await setSelectedReadState(ids, isRead);
        const idSet = new Set(ids);
        const nowIso = new Date().toISOString();
        setRows((prev) =>
          prev.map((item) =>
            idSet.has(item.id)
              ? { ...item, isRead, readAt: isRead ? item.readAt || nowIso : null }
              : item,
          ),
        );
        setSelectedIds((prev) => prev.filter((id) => !idSet.has(id)));
        toast.success(getReadStateToast(markedCount, isRead));
        // No filtro "Não vistas" o item marcado sai da lista e a página se completa.
        if (filter === "unread") await fetchPage(page, pageSize);
      } catch (err) {
        toast.error(toUserToastMessage(err));
      } finally {
        setIsMutating(false);
      }
    },
    [isMutating, setSelectedReadState, filter, fetchPage, page, pageSize],
  );

  const handleDeleteIds = useCallback(
    async (ids: string[]) => {
      if (isMutating || ids.length === 0) return;
      setBatchDeleteDialogOpen(false);
      setIsMutating(true);
      setIsDeleting(true);
      const loadingToastId = toast.loading(
        ids.length === 1
          ? "Apagando notificação..."
          : `Apagando ${ids.length} notificações...`,
      );
      try {
        const deletedCount = await deleteNotifications(ids);
        const nextTotal = Math.max(0, total - deletedCount);
        const nextMaxPage = Math.max(1, Math.ceil(nextTotal / pageSize));
        setSelectedIds([]);
        toast.success(
          deletedCount === 1
            ? "Notificação apagada."
            : `${deletedCount} notificações apagadas.`,
          { id: loadingToastId },
        );

        if (page > nextMaxPage) {
          setPage(nextMaxPage);
        } else {
          await fetchPage(page, pageSize);
        }
      } catch (err) {
        toast.error(toUserToastMessage(err), { id: loadingToastId });
      } finally {
        setIsDeleting(false);
        setIsMutating(false);
      }
    },
    [isMutating, deleteNotifications, total, pageSize, page, fetchPage],
  );

  const subtitleText = getSubtitle(filter, total, unreadCount);

  return (
    <TooltipProvider>
      <div className="flex w-full flex-col gap-5">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2.5">
              <Bell className="size-5 text-primary" aria-hidden />
              <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                Notificações
              </h1>
            </div>
            <p className="text-sm text-muted-foreground tabular-nums">{subtitleText}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="max-lg:h-11"
              disabled={isMutating || unreadCount === 0}
              onClick={() => void handleMarkAllAsRead()}
            >
              <CheckCheck data-icon="inline-start" />
              Marcar todas como vistas
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="max-lg:h-11"
              onClick={() => setSettingsOpen(true)}
            >
              <Settings data-icon="inline-start" />
              Configurar
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="max-lg:h-11"
              disabled={isLoadingPage}
              onClick={() => void fetchPage(page, pageSize)}
            >
              {isLoadingPage ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <RefreshCw data-icon="inline-start" />
              )}
              Atualizar
            </Button>
          </div>
        </header>

        {/* Travado ao salvar: a recarga da marcação usa o filtro de quando ela começou. */}
        <NotificationsFilter value={filter} disabled={isMutating} onChange={handleFilterChange} />

        <NotificationsSelectionBar
          selectedCount={selectedIds.length}
          selectedUnreadCount={selectedUnreadCount}
          isMutating={isMutating}
          onClearSelection={() => setSelectedIds([])}
          onMarkSelectedAsRead={() => void handleSetReadState(selectedIds, true)}
          onMarkSelectedAsUnread={() => void handleSetReadState(selectedIds, false)}
          onOpenBatchDelete={() => setBatchDeleteDialogOpen(true)}
        />

        {isLoadingPage && rows.length === 0 ? (
          <div className="flex flex-col gap-3 rounded-md border border-border p-4">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : pageError ? (
          <Alert variant="destructive">
            <CircleAlert className="size-4" aria-hidden />
            <AlertTitle>Erro ao carregar notificações</AlertTitle>
            <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <span>{pageError}</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="max-lg:h-11"
                onClick={() => void fetchPage(page, pageSize)}
              >
                <RefreshCw data-icon="inline-start" />
                Tentar novamente
              </Button>
            </AlertDescription>
          </Alert>
        ) : rows.length === 0 ? (
          <Empty className="border border-border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Bell />
              </EmptyMedia>
              <EmptyTitle>{EMPTY_COPY[filter].title}</EmptyTitle>
              <EmptyDescription>{EMPTY_COPY[filter].description}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <NotificationsList
            rows={rows}
            supabaseId={supabaseId}
            tz={tz}
            selectedSet={selectedSet}
            allPageSelected={allPageSelected}
            somePageSelected={somePageSelected}
            isMutating={isMutating}
            isLoading={isDeleting || (isLoadingPage && rows.length > 0)}
            loadingLabel={isDeleting ? "Apagando notificações..." : "Atualizando notificações..."}
            onToggleSelectAll={toggleSelectAllOnPage}
            onToggleSelectRow={toggleSelectRow}
            onSetReadState={(id, isRead) => void handleSetReadState([id], isRead)}
            onDeleteOne={(id) => void handleDeleteIds([id])}
          />
        )}

        <NotificationsPagination
          page={page}
          pageSize={pageSize}
          total={total}
          totalPages={totalPages}
          isLoading={isLoadingPage}
          onPageSizeChange={handlePageSizeChange}
          onPageChange={handlePageChange}
        />

        <NotificationsBatchDeleteDialog
          open={batchDeleteDialogOpen}
          selectedCount={selectedIds.length}
          isMutating={isMutating}
          onOpenChange={setBatchDeleteDialogOpen}
          onConfirmDelete={() => void handleDeleteIds(selectedIds)}
        />

        <NotificationsSettingsSheet
          open={settingsOpen}
          onOpenChange={setSettingsOpen}
          supabaseId={supabaseId}
        />
      </div>
    </TooltipProvider>
  );
}
