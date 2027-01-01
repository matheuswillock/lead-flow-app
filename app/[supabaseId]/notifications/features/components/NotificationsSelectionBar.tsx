"use client";

import { CheckCheck, Mail, Trash2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/reui/alert-dialog";
import { Button } from "@/components/reui/button";

type NotificationsSelectionBarProps = {
  selectedCount: number;
  selectedUnreadCount: number;
  isMutating: boolean;
  onClearSelection: () => void;
  onMarkSelectedAsRead: () => void;
  onMarkSelectedAsUnread: () => void;
  onOpenBatchDelete: () => void;
};

export function NotificationsSelectionBar({
  selectedCount,
  selectedUnreadCount,
  isMutating,
  onClearSelection,
  onMarkSelectedAsRead,
  onMarkSelectedAsUnread,
  onOpenBatchDelete,
}: NotificationsSelectionBarProps) {
  if (selectedCount <= 0) return null;

  return (
    <div
      role="region"
      aria-label="Ações para notificações selecionadas"
      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/40 px-4 py-2.5"
    >
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm font-medium text-foreground tabular-nums">
          {selectedCount}{" "}
          {selectedCount === 1 ? "notificação selecionada" : "notificações selecionadas"}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="max-lg:h-11"
          disabled={isMutating}
          onClick={onClearSelection}
        >
          Limpar seleção
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="max-lg:h-11"
          disabled={isMutating || selectedUnreadCount === 0}
          onClick={onMarkSelectedAsRead}
        >
          <CheckCheck data-icon="inline-start" />
          Marcar como vistas
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="max-lg:h-11"
          disabled={isMutating || selectedUnreadCount === selectedCount}
          onClick={onMarkSelectedAsUnread}
        >
          <Mail data-icon="inline-start" />
          Marcar como não vistas
        </Button>
        <Button
          type="button"
          variant="destructive"
          size="sm"
          className="max-lg:h-11"
          disabled={isMutating}
          onClick={onOpenBatchDelete}
        >
          <Trash2 data-icon="inline-start" />
          Apagar selecionadas
        </Button>
      </div>
    </div>
  );
}

type NotificationsBatchDeleteDialogProps = {
  open: boolean;
  selectedCount: number;
  isMutating: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirmDelete: () => void;
};

export function NotificationsBatchDeleteDialog({
  open,
  selectedCount,
  isMutating,
  onOpenChange,
  onConfirmDelete,
}: NotificationsBatchDeleteDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent size="sm">
        <AlertDialogHeader>
          <AlertDialogMedia className="bg-destructive/10 text-destructive dark:bg-destructive/20 dark:text-destructive">
            <Trash2 />
          </AlertDialogMedia>
          <AlertDialogTitle>Apagar notificações selecionadas?</AlertDialogTitle>
          <AlertDialogDescription>
            {selectedCount === 1
              ? "A notificação selecionada será removida permanentemente."
              : `As ${selectedCount} notificações selecionadas serão removidas permanentemente.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel variant="ghost" disabled={isMutating}>
            Cancelar
          </AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={isMutating}
            onClick={(event) => {
              event.preventDefault();
              onConfirmDelete();
            }}
          >
            Apagar
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
