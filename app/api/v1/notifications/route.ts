import { NextRequest, NextResponse, connection } from "next/server";
import { getTeamAccess } from "@/app/api/v1/utils/teamAccess";
import { notificationUseCase } from "@/app/api/useCases/notifications/NotificationUseCase";
import { Output } from "@/lib/output";
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted";
import { parseNotificationListFilter } from "@/lib/notifications/notification-list-filter";

function parseNotificationIdsBody(body: unknown): string[] | null {
  if (!body || typeof body !== "object") return null;
  const rawIds = (body as { notificationIds?: unknown }).notificationIds;
  if (!Array.isArray(rawIds)) return null;
  return rawIds.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
}

/** Sem `isRead`, mantém o comportamento original da rota: marcar como vista. */
function parseIsReadBody(body: unknown): boolean | null {
  if (!body || typeof body !== "object" || !("isRead" in body)) return true;
  return typeof body.isRead === "boolean" ? body.isRead : null;
}

export async function GET(request: NextRequest) {
  await connection();

  try {
    const teamAccess = await getTeamAccess(request, { allowReadOnlyWrites: true });
    if (teamAccess.error) {
      return NextResponse.json(teamAccess.error, { status: teamAccess.status });
    }

    const { searchParams } = new URL(request.url);
    const limitParam = searchParams.get("limit");
    const offsetParam = searchParams.get("offset");
    const parsedLimit = limitParam === null ? Number.NaN : Number(limitParam);
    const parsedOffset = offsetParam === null ? Number.NaN : Number(offsetParam);
    const limit = Number.isFinite(parsedLimit) ? parsedLimit : 100;
    const offset = Number.isFinite(parsedOffset) ? parsedOffset : 0;

    const filter = parseNotificationListFilter(searchParams.get("filter"));
    if (!filter) {
      return NextResponse.json(new Output(false, [], ["Filtro de notificações inválido"], null), {
        status: 400,
      });
    }

    const output = await notificationUseCase.listNotifications({
      recipientProfileId: teamAccess.access.profileId,
      limit,
      offset,
      filter,
    });

    return NextResponse.json(output, { status: output.isValid ? 200 : 400 });
  } catch (error) {
    rethrowIfPrerenderInterrupted(error);
    console.error("[NotificationsRoute][GET] Erro ao listar notificações:", error);
    return NextResponse.json(
      new Output(false, [], ["Erro interno ao listar notificações"], null),
      { status: 500 },
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const teamAccess = await getTeamAccess(request, { allowReadOnlyWrites: true });
    if (teamAccess.error) {
      return NextResponse.json(teamAccess.error, { status: teamAccess.status });
    }

    const body = await request.json().catch(() => null);
    const hasNotificationIdsField =
      body !== null && typeof body === "object" && "notificationIds" in body;
    const isRead = parseIsReadBody(body);

    // Voltar para não vista exige escolher quais: sem ids, um `isRead: false` marcaria todas como vistas.
    if (isRead === null || (!isRead && !hasNotificationIdsField)) {
      return NextResponse.json(
        new Output(false, [], ["Estado de leitura inválido"], null),
        { status: 400 },
      );
    }

    if (hasNotificationIdsField) {
      const notificationIds = parseNotificationIdsBody(body);
      if (!notificationIds || notificationIds.length === 0) {
        return NextResponse.json(
          new Output(false, [], ["Selecione ao menos uma notificação válida"], null),
          { status: 400 },
        );
      }

      const input = { recipientProfileId: teamAccess.access.profileId, notificationIds };
      const output = isRead
        ? await notificationUseCase.markSelectedAsRead(input)
        : await notificationUseCase.markSelectedAsUnread(input);

      return NextResponse.json(output, { status: output.isValid ? 200 : 400 });
    }

    const output = await notificationUseCase.markAllAsRead({
      recipientProfileId: teamAccess.access.profileId,
    });

    return NextResponse.json(output, { status: output.isValid ? 200 : 400 });
  } catch (error) {
    rethrowIfPrerenderInterrupted(error);
    console.error("[NotificationsRoute][PATCH] Erro ao marcar notificações:", error);
    return NextResponse.json(
      new Output(false, [], ["Erro interno ao atualizar notificações"], null),
      { status: 500 },
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const teamAccess = await getTeamAccess(request, { allowReadOnlyWrites: true });
    if (teamAccess.error) {
      return NextResponse.json(teamAccess.error, { status: teamAccess.status });
    }

    const body = await request.json().catch(() => null);
    const notificationIds = parseNotificationIdsBody(body);
    if (!notificationIds || notificationIds.length === 0) {
      return NextResponse.json(
        new Output(false, [], ["Selecione ao menos uma notificação para apagar"], null),
        { status: 400 },
      );
    }

    const output = await notificationUseCase.deleteNotifications({
      recipientProfileId: teamAccess.access.profileId,
      notificationIds,
    });

    return NextResponse.json(output, { status: output.isValid ? 200 : 400 });
  } catch (error) {
    rethrowIfPrerenderInterrupted(error);
    console.error("[NotificationsRoute][DELETE] Erro ao apagar notificações:", error);
    return NextResponse.json(
      new Output(false, [], ["Erro interno ao apagar notificações"], null),
      { status: 500 },
    );
  }
}
