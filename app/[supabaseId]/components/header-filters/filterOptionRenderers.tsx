"use client";

import type { CSSProperties, ReactNode } from "react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/reui/badge";
import { LeadStatusBadge } from "@/components/lead-status-badge";
import { getLeadStatusStageColor } from "@/lib/lead-status";
import { cn } from "@/lib/utils";
import type {
  FilterOption,
  FilterValueDisplayContext,
} from "@/components/reui/filters/filters-types";

export interface DateRangeValue {
  from: string;
  to: string;
}

export function isDateRangeValue(value: unknown): value is DateRangeValue {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<DateRangeValue>;
  return typeof candidate.from === "string";
}

function formatDateKeyPtBr(dateKey: string): string {
  if (!dateKey) return "";
  const [year, month, day] = dateKey.split("-").map(Number);
  if (!year || !month || !day) return dateKey;
  const date = new Date(year, month - 1, day);
  if (Number.isNaN(date.getTime())) return dateKey;
  return format(date, "dd/MM/yyyy", { locale: ptBR });
}

export function formatDateRangeText(value: unknown): string {
  if (!isDateRangeValue(value) || !value.from) return "";
  const start = formatDateKeyPtBr(value.from);
  if (!value.to) return `A partir de ${start}`;
  if (value.from === value.to) return start;
  return `${start} · ${formatDateKeyPtBr(value.to)}`;
}

export function renderDateRangeValue(
  context: FilterValueDisplayContext<DateRangeValue | undefined, unknown>
): ReactNode {
  const text = formatDateRangeText(context.value);
  if (!text) return context.labels.selectPlaceholder;
  return <span className="font-mono text-xs tabular-nums">{text}</span>;
}

export function dateRangeValueText(
  context: FilterValueDisplayContext<DateRangeValue | undefined, unknown>
): string {
  return formatDateRangeText(context.value) || context.labels.noValue;
}

export interface MemberOptionInput {
  id: string;
  name?: string | null;
  email?: string | null;
  avatarUrl?: string | null;
}

function getInitials(label: string): string {
  const parts = label.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function buildMemberFilterOptions(
  members: readonly MemberOptionInput[]
): FilterOption<MemberOptionInput>[] {
  return members.map((member) => {
    const label = member.name?.trim() || member.email?.trim() || "Sem nome";
    return {
      value: member.id,
      label,
      data: member,
      icon: (
        <Avatar className="size-4 shrink-0">
          {member.avatarUrl ? <AvatarImage src={member.avatarUrl} alt={label} /> : null}
          <AvatarFallback className="text-[11px] font-semibold">
            {getInitials(label)}
          </AvatarFallback>
        </Avatar>
      ),
    };
  });
}

export function renderMemberSelectionValue(
  context: FilterValueDisplayContext<unknown, MemberOptionInput>
): ReactNode {
  const { options, values, labels } = context;
  if (values.length === 0) return labels.selectPlaceholder;
  if (options.length === 1) {
    const [first] = options;
    return (
      <span className="flex items-center gap-1.5 truncate">
        {first.icon}
        <span className="truncate">{first.label}</span>
      </span>
    );
  }
  if (options.length === 2) {
    return (
      <span className="flex items-center gap-1.5 truncate">
        <span className="flex -space-x-1">
          {options.map((opt) => (
            <span key={opt.value} className="inline-flex rounded-full ring-1 ring-background">
              {opt.icon}
            </span>
          ))}
        </span>
        <span className="truncate">{options.map((opt) => opt.label).join(", ")}</span>
      </span>
    );
  }
  return <span className="tabular-nums">{labels.valueCount(values.length)}</span>;
}

export function buildStageFilterOptions(
  options: ReadonlyArray<{ value: string; label: string }>
): FilterOption<{ stageColor: string }>[] {
  return options.map((opt) => {
    const stageColor = getLeadStatusStageColor(opt.value);
    return {
      value: opt.value,
      label: opt.label,
      data: { stageColor },
      icon: (
        <span
          aria-hidden="true"
          className="size-2.5 shrink-0 rounded-full bg-[var(--stage-color)]"
          style={{ "--stage-color": stageColor } as CSSProperties}
        />
      ),
    };
  });
}

export function renderLeadStatusValue(
  context: FilterValueDisplayContext<unknown, { stageColor: string }>
): ReactNode {
  const { options, values, labels } = context;
  if (values.length === 0) return labels.selectPlaceholder;
  if (options.length === 1) {
    const [first] = options;
    return (
      <LeadStatusBadge
        status={first.value}
        label={first.label}
        className="px-2 py-0 text-[11px] leading-4"
      />
    );
  }
  if (options.length === 2) {
    return (
      <span className="flex items-center gap-1.5">
        {options.map((opt) => (
          <span key={opt.value} className="inline-flex items-center gap-1">
            {opt.icon}
            <span className="truncate">{opt.label}</span>
          </span>
        ))}
      </span>
    );
  }
  return (
    <span className="flex items-center gap-1.5">
      <span className="flex items-center gap-0.5">
        {options.slice(0, 3).map((opt) => (
          <span key={opt.value}>{opt.icon}</span>
        ))}
      </span>
      <span className="tabular-nums">{labels.valueCount(values.length)}</span>
    </span>
  );
}

export type SemanticTone = "success" | "warning" | "danger" | "info" | "neutral";

const TONE_DOT_CLASS: Record<SemanticTone, string> = {
  success: "bg-semantic-success",
  warning: "bg-semantic-warning",
  danger: "bg-semantic-danger",
  info: "bg-semantic-info",
  neutral: "bg-muted-foreground",
};

const TONE_BADGE_CLASS: Record<SemanticTone, string> = {
  success: "border-semantic-success-border bg-semantic-success-surface text-semantic-success",
  warning: "border-semantic-warning-border bg-semantic-warning-surface text-semantic-warning",
  danger: "border-semantic-danger-border bg-semantic-danger-surface text-semantic-danger",
  info: "border-semantic-info-border bg-semantic-info-surface text-semantic-info",
  neutral: "border-border bg-muted text-muted-foreground",
};

export interface SemanticOptionInput {
  value: string;
  label: string;
  tone: SemanticTone;
}

export function buildSemanticBadgeOptions(
  items: readonly SemanticOptionInput[]
): FilterOption<{ tone: SemanticTone }>[] {
  return items.map((item) => ({
    value: item.value,
    label: item.label,
    data: { tone: item.tone },
    icon: (
      <span
        aria-hidden="true"
        className={cn("size-2 shrink-0 rounded-full", TONE_DOT_CLASS[item.tone])}
      />
    ),
  }));
}

export function renderSemanticSelectionValue(
  context: FilterValueDisplayContext<unknown, { tone: SemanticTone }>
): ReactNode {
  const { options, values, labels } = context;
  if (values.length === 0) return labels.selectPlaceholder;
  if (options.length === 1) {
    const [first] = options;
    const tone = first.data?.tone ?? "neutral";
    return (
      <Badge
        variant="outline"
        className={cn("rounded-md px-1.5 py-0 text-[11px] font-medium leading-4", TONE_BADGE_CLASS[tone])}
      >
        {first.label}
      </Badge>
    );
  }
  if (options.length === 2) {
    return (
      <span className="flex items-center gap-1.5 truncate">
        {options.map((opt) => (
          <span key={opt.value} className="inline-flex items-center gap-1">
            {opt.icon}
            <span>{opt.label}</span>
          </span>
        ))}
      </span>
    );
  }
  return (
    <span className="flex items-center gap-1.5">
      <span className="flex items-center gap-0.5">
        {options.slice(0, 3).map((opt) => (
          <span key={opt.value}>{opt.icon}</span>
        ))}
      </span>
      <span className="tabular-nums">{labels.valueCount(values.length)}</span>
    </span>
  );
}
