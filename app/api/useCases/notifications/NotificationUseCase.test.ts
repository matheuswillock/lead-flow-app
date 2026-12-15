import { describe, expect, it, mock } from "bun:test";
import type { INotificationRepository } from "@/app/api/infra/data/repositories/notification/INotificationRepository";

mock.module("server-only", () => ({}));

const { NotificationService, notificationService } = await import(
  "@/app/api/services/notifications/NotificationService"
);
const { NotificationUseCase } = await import("./NotificationUseCase");

function createRepositoryMock(
  overrides?: Partial<INotificationRepository>,
): INotificationRepository {
  return {
    createSystemNotification: async () => undefined,
    createNotification: async (input) => ({
      id: "notif-1",
      type: input.type,
      message: input.message,
      metadata: null,
    }),
    createNotificationsMany: async () => 1,
    insertActivityReactionNotificationRaw: async () => ({ id: "notif-raw" }),
    listByRecipient: async () => ({ notifications: [], total: 0 }),
    countUnreadByRecipient: async () => 0,
    markAllAsReadByRecipient: async () => 0,
    markSelectedAsReadByRecipient: async () => 0,
    deleteByRecipient: async () => 0,
    findProfileDisplayNames: async () => [],
    ...overrides,
  };
}

describe("NotificationService + NotificationUseCase", () => {
  it("NotificationService delega marcação selecionada e exclusão ao NotificationRepository", async () => {
    const markSelectedSpy = mock(async () => 2);
    const deleteSpy = mock(async () => 1);
    const service = new NotificationService(
      createRepositoryMock({
        markSelectedAsReadByRecipient: markSelectedSpy,
        deleteByRecipient: deleteSpy,
      }),
    );

    const marked = await service.markSelectedAsReadByRecipient({
      recipientProfileId: "prof-1",
      notificationIds: ["n1", "n2", "n1", ""],
    });
    expect(marked).toBe(2);
    expect(markSelectedSpy).toHaveBeenCalledWith("prof-1", ["n1", "n2"]);

    const deleted = await service.deleteByRecipient({
      recipientProfileId: "prof-1",
      notificationIds: ["n3", "n3"],
    });
    expect(deleted).toBe(1);
    expect(deleteSpy).toHaveBeenCalledWith("prof-1", ["n3"]);
  });

  it("NotificationUseCase valida listas vazias antes de chamar o serviço", async () => {
    const useCase = new NotificationUseCase();

    const markEmpty = await useCase.markSelectedAsRead({
      recipientProfileId: "prof-1",
      notificationIds: [" ", ""],
    });
    expect(markEmpty.isValid).toBe(false);
    expect(markEmpty.errorMessages).toEqual(["Selecione ao menos uma notificação"]);

    const deleteEmpty = await useCase.deleteNotifications({
      recipientProfileId: "prof-1",
      notificationIds: [],
    });
    expect(deleteEmpty.isValid).toBe(false);
    expect(deleteEmpty.errorMessages).toEqual(["Selecione ao menos uma notificação para apagar"]);
  });

  it("NotificationUseCase deduplica IDs e retorna contadores de leitura e exclusão", async () => {
    const originalMark = notificationService.markSelectedAsReadByRecipient.bind(notificationService);
    const originalDelete = notificationService.deleteByRecipient.bind(notificationService);

    const markMock = mock(async () => 2);
    const deleteMock = mock(async () => 2);
    notificationService.markSelectedAsReadByRecipient = markMock;
    notificationService.deleteByRecipient = deleteMock;

    try {
      const useCase = new NotificationUseCase();
      const markOut = await useCase.markSelectedAsRead({
        recipientProfileId: "prof-1",
        notificationIds: ["n1", "n2", "n1"],
      });
      expect(markOut.isValid).toBe(true);
      expect(markOut.result).toEqual({ markedCount: 2 });
      expect(markMock).toHaveBeenCalledWith({
        recipientProfileId: "prof-1",
        notificationIds: ["n1", "n2"],
      });

      const deleteOut = await useCase.deleteNotifications({
        recipientProfileId: "prof-1",
        notificationIds: ["n1", "n2", "n2"],
      });
      expect(deleteOut.isValid).toBe(true);
      expect(deleteOut.result).toEqual({ deletedCount: 2 });
      expect(deleteMock).toHaveBeenCalledWith({
        recipientProfileId: "prof-1",
        notificationIds: ["n1", "n2"],
      });
    } finally {
      notificationService.markSelectedAsReadByRecipient = originalMark;
      notificationService.deleteByRecipient = originalDelete;
    }
  });
});
