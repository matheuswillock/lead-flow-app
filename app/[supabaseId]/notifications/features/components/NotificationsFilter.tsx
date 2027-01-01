"use client";

import { ToggleGroup, ToggleGroupItem } from "@/components/reui/toggle-group";
import {
  NOTIFICATION_LIST_FILTERS,
  type NotificationListFilter,
} from "@/lib/notifications/notification-list-filter";

const FILTER_LABELS: Record<NotificationListFilter, string> = {
  all: "Todas",
  unread: "Não vistas",
  urgent: "Urgentes",
};

type NotificationsFilterProps = {
  value: NotificationListFilter;
  disabled: boolean;
  onChange: (filter: NotificationListFilter) => void;
};

export function NotificationsFilter({ value, disabled, onChange }: NotificationsFilterProps) {
  return (
    <ToggleGroup
      type="single"
      variant="outline"
      value={value}
      disabled={disabled}
      aria-label="Filtrar notificações"
      className="flex-wrap justify-start"
      onValueChange={(next) => {
        // O Radix devolve vazio ao clicar no filtro já ativo: um deles fica sempre ligado.
        const selected = NOTIFICATION_LIST_FILTERS.find((filter) => filter === next);
        if (selected) onChange(selected);
      }}
    >
      {NOTIFICATION_LIST_FILTERS.map((filter) => (
        <ToggleGroupItem
          key={filter}
          value={filter}
          className="px-3 data-[state=on]:border-primary/50 data-[state=on]:bg-primary/10 data-[state=on]:text-foreground"
        >
          {FILTER_LABELS[filter]}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
