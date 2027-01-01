import { afterEach, describe, expect, it, mock, spyOn } from "bun:test";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { toast } from "@/components/smoothui/toast";
import type { NotificationItem, NotificationsListResponse } from "../context/NotificationsTypes";

const listNotificationsPageMock = mock(
  async (_params: { limit: number; offset: number; filter: string }): Promise<NotificationsListResponse> => ({
    notifications: [],
    total: 0,
    limit: 20,
    offset: 0,
  }),
);
const markAllAsReadMock = mock(async () => undefined);
const setSelectedReadStateMock = mock(async (ids: string[], _isRead: boolean) => ids.length);
const deleteNotificationsMock = mock(async (ids: string[]) => ids.length);

mock.module("next/navigation", () => ({
  useParams: () => ({ supabaseId: "sb-user-1" }),
}));

mock.module("@/app/context/TeamContext", () => ({
  useTeamContext: () => ({ activeTeamId: "team-1" }),
}));

mock.module("@/app/context/UserContext", () => ({
  useUser: () => ({ user: { id: "profile-1" } }),
}));

mock.module("@/app/context/TimezoneContext", () => ({
  useTimezone: () => ({ tz: "America/Sao_Paulo" }),
}));

mock.module("../context/NotificationsHook", () => ({
  useNotifications: () => ({
    notifications: [],
    unreadCount: 2,
    total: 25,
    isLoadingList: false,
    isLoadingUnread: false,
    error: null,
    realtimeRevision: 0,
    loadNotifications: async () => undefined,
    listNotificationsPage: listNotificationsPageMock,
    refreshUnreadCount: async () => undefined,
    markAllAsRead: markAllAsReadMock,
    setSelectedReadState: setSelectedReadStateMock,
    deleteNotifications: deleteNotificationsMock,
  }),
}));

mock.module("../components/NotificationsSettingsSheet", () => ({
  NotificationsSettingsSheet: () => null,
}));

const { NotificationsContainer } = await import("./NotificationsContainer");

afterEach(() => {
  toast.close();
  cleanup();
  listNotificationsPageMock.mockClear();
  markAllAsReadMock.mockClear();
  setSelectedReadStateMock.mockClear();
  deleteNotificationsMock.mockClear();
});

function makeNotification(overrides: Partial<NotificationItem> = {}): NotificationItem {
  return {
    id: "notif-1",
    recipientProfileId: "profile-1",
    actorProfileId: null,
    teamId: "team-1",
    type: "MEETING_FOLLOW_UP_DIGEST",
    message: "Reunião com Ana Costa aguarda confirmação. Marque como realizada ou no-show.",
    metadata: {
      leadId: "lead-1",
      leadCode: "L-1029",
      leadName: "Ana Costa",
      leadCount: 1,
      role: "closer",
    },
    isRead: false,
    readAt: null,
    createdAt: "2026-12-14T11:00:00.000Z",
    updatedAt: "2026-12-14T11:00:00.000Z",
    actor: null,
    ...overrides,
  };
}

describe("NotificationsContainer", () => {
  it("exibe lista paginada com link Abrir lead para reunião aguardando confirmação e permite marcar selecionadas como vistas e apagar", async () => {
    listNotificationsPageMock.mockImplementation(async ({ limit, offset }) => ({
      notifications:
        offset === 0
          ? [
              makeNotification({ id: "notif-1" }),
              makeNotification({
                id: "notif-2",
                type: "LEAD_ORPHANED",
                message: "O lead Carlos Silva ficou sem responsável.",
                metadata: { leadCode: "L-2040", leadName: "Carlos Silva" },
                isRead: true,
                readAt: "2026-12-14T10:00:00.000Z",
              }),
            ]
          : [
              makeNotification({
                id: "notif-3",
                message: "Reunião com Marina Dias aguarda confirmação. Marque como realizada ou no-show.",
                metadata: { leadCode: "L-3050", leadName: "Marina Dias" },
              }),
            ],
      total: 25,
      limit,
      offset,
    }));

    render(<NotificationsContainer />);

    await waitFor(() => {
      expect(listNotificationsPageMock).toHaveBeenCalledWith({ limit: 20, offset: 0, filter: "all" });
    });

    const leadLinks = await screen.findAllByRole("link", { name: /Abrir lead/i });
    expect(leadLinks[0]?.getAttribute("href")).toBe("/sb-user-1/crm?leadCode=L-1029");
    expect(screen.getByText(/Página 1 de 2 · 25 notificações/)).toBeTruthy();

    // Avança para a página 2
    fireEvent.click(screen.getByRole("button", { name: "Próxima página" }));
    await waitFor(() => {
      expect(listNotificationsPageMock).toHaveBeenCalledWith({ limit: 20, offset: 20, filter: "all" });
    });
    expect((await screen.findAllByText(/Marina Dias/)).length).toBeGreaterThan(0);

    // Volta para página 1, seleciona a notificação não vista e marca como vista
    fireEvent.click(screen.getByRole("button", { name: "Página anterior" }));
    await waitFor(() => {
      expect(screen.getAllByText(/Ana Costa/).length).toBeGreaterThan(0);
    });

    const checkboxes = screen.getAllByRole("checkbox", {
      name: /Selecionar notificação: Reunião com Ana Costa/i,
    });
    fireEvent.click(checkboxes[0]!);

    fireEvent.click(screen.getByRole("button", { name: "Marcar como vistas" }));
    await waitFor(() => {
      expect(setSelectedReadStateMock).toHaveBeenCalledWith(["notif-1"], true);
    });

    // Seleciona novamente para apagar em lote com confirmação
    fireEvent.click(checkboxes[0]!);
    fireEvent.click(screen.getByRole("button", { name: "Apagar selecionadas" }));
    expect(await screen.findByText("Apagar notificações selecionadas?")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Apagar" }));

    await waitFor(() => {
      expect(deleteNotificationsMock).toHaveBeenCalledWith(["notif-1"]);
    });
  });

  it("volta uma notificação vista para não vista, individualmente e em lote", async () => {
    listNotificationsPageMock.mockImplementation(async ({ limit, offset }) => ({
      notifications: [makeNotification({ id: "notif-read", isRead: true, readAt: "2026-12-14T12:00:00.000Z" })],
      total: 1,
      limit,
      offset,
    }));

    render(<NotificationsContainer />);

    fireEvent.click((await screen.findAllByRole("button", { name: "Marcar notificação como não vista" }))[0]!);
    await waitFor(() => {
      expect(setSelectedReadStateMock).toHaveBeenCalledWith(["notif-read"], false);
    });
    await screen.findAllByRole("button", { name: "Marcar notificação como vista" });

    fireEvent.click(screen.getAllByRole("button", { name: "Marcar notificação como vista" })[0]!);
    await screen.findAllByRole("button", { name: "Marcar notificação como não vista" });
    setSelectedReadStateMock.mockClear();

    fireEvent.click(screen.getAllByRole("checkbox", { name: /Selecionar notificação: Reunião/i })[0]!);
    fireEvent.click(screen.getByRole("button", { name: "Marcar como não vistas" }));
    await waitFor(() => {
      expect(setSelectedReadStateMock).toHaveBeenCalledWith(["notif-read"], false);
    });
  });

  it("filtra no servidor, volta à página 1 e recarrega ao marcar como vista em Não vistas", async () => {
    let unread = [makeNotification({ id: "notif-unread" })];
    listNotificationsPageMock.mockImplementation(async ({ limit, offset, filter }) => ({
      notifications: filter === "unread" ? unread : [makeNotification({ id: "notif-unread" })],
      total: filter === "unread" ? unread.length : 25,
      limit,
      offset,
    }));

    render(<NotificationsContainer />);
    fireEvent.click(await screen.findByRole("button", { name: "Próxima página" }));
    await waitFor(() => {
      expect(listNotificationsPageMock).toHaveBeenCalledWith({ limit: 20, offset: 20, filter: "all" });
    });

    fireEvent.click(screen.getByRole("radio", { name: "Não vistas" }));
    await waitFor(() => {
      expect(listNotificationsPageMock).toHaveBeenLastCalledWith({ limit: 20, offset: 0, filter: "unread" });
    });

    unread = [];
    const readButtons = await screen.findAllByRole("button", { name: "Marcar notificação como vista" });
    await waitFor(() => expect(screen.queryByText("Atualizando notificações...")).toBeNull());
    fireEvent.click(readButtons[0]!);
    expect(await screen.findByText("Nenhuma notificação não vista")).toBeTruthy();
  });

  it("trava o filtro enquanto uma marcação está salvando", async () => {
    let finish: (count: number) => void = () => undefined;
    setSelectedReadStateMock.mockImplementationOnce(
      () => new Promise<number>((resolve) => { finish = resolve; }),
    );
    listNotificationsPageMock.mockImplementation(async ({ limit, offset }) => ({
      notifications: [makeNotification({ id: "notif-1" })],
      total: 1,
      limit,
      offset,
    }));

    render(<NotificationsContainer />);
    fireEvent.click((await screen.findAllByRole("button", { name: "Marcar notificação como vista" }))[0]!);

    const urgent = () => screen.getByRole("radio", { name: "Urgentes" }) as HTMLButtonElement;
    await waitFor(() => expect(urgent().disabled).toBe(true));
    finish(1);
    await waitFor(() => expect(urgent().disabled).toBe(false));
  });

  it("mostra o selo Urgente em todos os tipos que pedem ação", async () => {
    listNotificationsPageMock.mockImplementation(async ({ limit, offset }) => ({
      notifications: [
        makeNotification({ id: "n1", type: "WEBHOOK_AUTO_PAUSED", metadata: null }),
        makeNotification({ id: "n2", type: "TEAM_MEMBER_ADDED", metadata: null }),
      ],
      total: 2,
      limit,
      offset,
    }));

    render(<NotificationsContainer />);

    // Um selo na tabela e um na lista do celular, só para a notificação urgente.
    expect(await screen.findAllByText("Urgente")).toHaveLength(2);
  });

  it("permite alterar quantidade de itens por página e apagar individualmente", async () => {
    listNotificationsPageMock.mockImplementation(async ({ limit, offset }) => ({
      notifications: [makeNotification({ id: "notif-single" })],
      total: 1,
      limit,
      offset,
    }));

    render(<NotificationsContainer />);

    await waitFor(() => {
      expect(listNotificationsPageMock).toHaveBeenCalledWith({ limit: 20, offset: 0, filter: "all" });
    });

    const pageSizeTrigger = await screen.findByRole("combobox", { name: "Itens por página" });
    fireEvent.click(pageSizeTrigger);
    fireEvent.click(await screen.findByRole("option", { name: "50" }));

    await waitFor(() => {
      expect(listNotificationsPageMock).toHaveBeenCalledWith({ limit: 50, offset: 0, filter: "all" });
    });

    const deleteButtons = screen.getAllByRole("button", { name: "Apagar notificação" });
    fireEvent.click(deleteButtons[0]!);

    await waitFor(() => {
      expect(deleteNotificationsMock).toHaveBeenCalledWith(["notif-single"]);
    });
  });

  it("exibe spinner na tabela, toast de processamento ao apagar e spinner no botão Atualizar", async () => {
    const toastLoadingSpy = spyOn(toast, "loading").mockReturnValue("toast-loading-1");
    const toastSuccessSpy = spyOn(toast, "success").mockReturnValue("toast-loading-1");

    let resolveDelete!: (count: number) => void;
    deleteNotificationsMock.mockImplementationOnce(
      () =>
        new Promise<number>((resolve) => {
          resolveDelete = resolve;
        }),
    );

    listNotificationsPageMock.mockImplementation(async ({ limit, offset }) => ({
      notifications: [makeNotification({ id: "notif-loading-1" })],
      total: 1,
      limit,
      offset,
    }));

    render(<NotificationsContainer />);

    await waitFor(() => {
      expect(listNotificationsPageMock).toHaveBeenCalledWith({ limit: 20, offset: 0, filter: "all" });
    });

    const checkboxes = await screen.findAllByRole("checkbox", {
      name: /Selecionar notificação: Reunião com Ana Costa/i,
    });
    fireEvent.click(checkboxes[0]!);
    fireEvent.click(screen.getByRole("button", { name: "Apagar selecionadas" }));
    expect(await screen.findByText("Apagar notificações selecionadas?")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Apagar" }));

    expect(await screen.findByText("Apagando notificações...")).toBeTruthy();
    expect(toastLoadingSpy).toHaveBeenCalledWith("Apagando notificação...");

    resolveDelete(1);

    await waitFor(() => {
      expect(screen.queryByText("Apagando notificações...")).toBeNull();
    });
    expect(toastSuccessSpy).toHaveBeenCalledWith("Notificação apagada.", {
      id: "toast-loading-1",
    });

    let resolveRefresh!: (res: NotificationsListResponse) => void;
    listNotificationsPageMock.mockImplementationOnce(
      () =>
        new Promise<NotificationsListResponse>((resolve) => {
          resolveRefresh = resolve;
        }),
    );

    const refreshButton = screen.getByRole("button", { name: /Atualizar/i });
    fireEvent.click(refreshButton);

    expect(refreshButton.hasAttribute("disabled")).toBe(true);
    expect(await screen.findByText("Atualizando notificações...")).toBeTruthy();

    resolveRefresh({
      notifications: [makeNotification({ id: "notif-loading-1" })],
      total: 1,
      limit: 20,
      offset: 0,
    });

    await waitFor(() => {
      expect(refreshButton.hasAttribute("disabled")).toBe(false);
    });

    toastLoadingSpy.mockRestore();
    toastSuccessSpy.mockRestore();
  });
});
