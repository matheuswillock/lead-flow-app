import { Output } from "@/lib/output";
import { notificationService } from "@/app/api/services/notifications/NotificationService";
import type { NotificationListFilter } from "@/lib/notifications/notification-list-filter";

type ListNotificationsInput = {
  recipientProfileId: string;
  limit?: number;
  offset?: number;
  filter?: NotificationListFilter;
};

type NotificationRecipientInput = {
  recipientProfileId: string;
};

type NotificationIdsRecipientInput = {
  recipientProfileId: string;
  notificationIds: string[];
};

const MAX_BATCH_IDS = 200;

function normalizeNotificationIds(ids: string[]): string[] {
  return Array.from(
    new Set(
      ids
        .map((id) => (typeof id === "string" ? id.trim() : ""))
        .filter((id) => id.length > 0),
    ),
  ).slice(0, MAX_BATCH_IDS);
}

export class NotificationUseCase {
  async listNotifications(input: ListNotificationsInput): Promise<Output> {
    try {
      const limit = Math.max(1, Math.min(input.limit ?? 100, 200));
      const offset = Math.max(0, input.offset ?? 0);

      const result = await notificationService.listByRecipient({
        recipientProfileId: input.recipientProfileId,
        limit,
        offset,
        filter: input.filter ?? "all",
      });

      return new Output(true, [], [], {
        notifications: result.notifications,
        total: result.total,
        limit,
        offset,
      });
    } catch (error) {
      console.error("[NotificationUseCase][listNotifications] Erro ao listar notificações:", error);
      return new Output(false, [], ["Erro ao listar notificações"], null);
    }
  }

  async countUnread(input: NotificationRecipientInput): Promise<Output> {
    try {
      const unreadCount = await notificationService.countUnreadByRecipient(input);
      return new Output(true, [], [], { unreadCount });
    } catch (error) {
      console.error("[NotificationUseCase][countUnread] Erro ao contar notificações:", error);
      return new Output(false, [], ["Erro ao consultar notificações"], null);
    }
  }

  async markAllAsRead(input: NotificationRecipientInput): Promise<Output> {
    try {
      const markedCount = await notificationService.markAllAsReadByRecipient(input);
      return new Output(true, ["Notificações marcadas como vistas"], [], { markedCount });
    } catch (error) {
      console.error("[NotificationUseCase][markAllAsRead] Erro ao atualizar notificações:", error);
      return new Output(false, [], ["Erro ao marcar notificações como vistas"], null);
    }
  }

  async markSelectedAsRead(input: NotificationIdsRecipientInput): Promise<Output> {
    try {
      const notificationIds = normalizeNotificationIds(input.notificationIds);
      if (notificationIds.length === 0) {
        return new Output(false, [], ["Selecione ao menos uma notificação"], null);
      }

      const markedCount = await notificationService.markSelectedAsReadByRecipient({
        recipientProfileId: input.recipientProfileId,
        notificationIds,
      });
      return new Output(true, ["Notificações marcadas como vistas"], [], { markedCount });
    } catch (error) {
      console.error("[NotificationUseCase][markSelectedAsRead] Erro ao atualizar notificações:", error);
      return new Output(false, [], ["Erro ao marcar notificações como vistas"], null);
    }
  }

  async markSelectedAsUnread(input: NotificationIdsRecipientInput): Promise<Output> {
    try {
      const notificationIds = normalizeNotificationIds(input.notificationIds);
      if (notificationIds.length === 0) {
        return new Output(false, [], ["Selecione ao menos uma notificação"], null);
      }

      const markedCount = await notificationService.markSelectedAsUnreadByRecipient({
        recipientProfileId: input.recipientProfileId,
        notificationIds,
      });
      return new Output(true, ["Notificações marcadas como não vistas"], [], { markedCount });
    } catch (error) {
      console.error("[NotificationUseCase][markSelectedAsUnread] Erro ao atualizar notificações:", error);
      return new Output(false, [], ["Erro ao marcar notificações como não vistas"], null);
    }
  }

  async deleteNotifications(input: NotificationIdsRecipientInput): Promise<Output> {
    try {
      const notificationIds = normalizeNotificationIds(input.notificationIds);
      if (notificationIds.length === 0) {
        return new Output(false, [], ["Selecione ao menos uma notificação para apagar"], null);
      }

      const deletedCount = await notificationService.deleteByRecipient({
        recipientProfileId: input.recipientProfileId,
        notificationIds,
      });
      return new Output(true, ["Notificações apagadas com sucesso"], [], { deletedCount });
    } catch (error) {
      console.error("[NotificationUseCase][deleteNotifications] Erro ao apagar notificações:", error);
      return new Output(false, [], ["Erro ao apagar notificações"], null);
    }
  }
}

export const notificationUseCase = new NotificationUseCase();
