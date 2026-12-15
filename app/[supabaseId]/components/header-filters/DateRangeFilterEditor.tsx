"use client";

import * as React from "react";
import { format, startOfMonth, subDays } from "date-fns";
import { ptBR } from "date-fns/locale";
import type { DateRange } from "react-day-picker";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Separator } from "@/components/ui/separator";
import type { FilterEditorProps } from "@/components/reui/filters/filters-types";
import { useTimezone } from "@/app/context/TimezoneContext";
import { nowInTz } from "@/lib/dates";
import { isDateRangeValue, type DateRangeValue } from "./filterOptionRenderers";

function parseDateKey(value: string): Date | undefined {
  if (!value) return undefined;
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return undefined;
  const date = new Date(year, month - 1, day);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function toDayPickerRange(value: unknown): DateRange | undefined {
  if (!isDateRangeValue(value)) return undefined;
  if (!value.from && !value.to) return undefined;
  return {
    from: parseDateKey(value.from),
    to: parseDateKey(value.to),
  };
}

function toDateRangeValue(range: DateRange | undefined): DateRangeValue | undefined {
  if (!range?.from) return undefined;
  return {
    from: format(range.from, "yyyy-MM-dd"),
    to: range.to ? format(range.to, "yyyy-MM-dd") : "",
  };
}

export function DateRangeFilterEditor({
  field,
  value,
  onValueChange,
  commit,
  cancel,
  labels,
}: FilterEditorProps<unknown, unknown>) {
  const { tz } = useTimezone();
  const today = React.useMemo(() => nowInTz(tz), [tz]);
  const currentYear = today.getFullYear();

  const fieldMeta = (field.data ?? {}) as { allowFutureDates?: boolean };
  const allowFutureDates = Boolean(fieldMeta.allowFutureDates);

  const [draftRange, setDraftRange] = React.useState<DateRange | undefined>(() =>
    toDayPickerRange(value)
  );

  React.useEffect(() => {
    setDraftRange(toDayPickerRange(value));
  }, [value]);

  const applyPresetRange = (range: DateRange) => {
    setDraftRange(range);
    const nextValue = toDateRangeValue(range);
    onValueChange(nextValue);
    commit(nextValue);
  };

  const handleSelect = (next: DateRange | undefined) => {
    setDraftRange(next);
    onValueChange(toDateRangeValue(next));
  };

  const handleConfirm = () => {
    const nextValue = toDateRangeValue(draftRange);
    if (!nextValue) {
      cancel();
      return;
    }
    commit(nextValue);
  };

  return (
    <div className="flex flex-col gap-2 p-2">
      <div className="flex flex-wrap gap-1 px-1">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 px-2 text-xs max-lg:h-11"
          onClick={() => applyPresetRange({ from: today, to: today })}
        >
          Hoje
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 px-2 text-xs max-lg:h-11"
          onClick={() => applyPresetRange({ from: subDays(today, 6), to: today })}
        >
          7 dias
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 px-2 text-xs max-lg:h-11"
          onClick={() => applyPresetRange({ from: subDays(today, 29), to: today })}
        >
          30 dias
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 px-2 text-xs max-lg:h-11"
          onClick={() => applyPresetRange({ from: startOfMonth(today), to: today })}
        >
          Este mês
        </Button>
      </div>

      <Separator />

      <Calendar
        mode="range"
        selected={draftRange}
        onSelect={handleSelect}
        captionLayout="dropdown"
        fromYear={2000}
        toYear={allowFutureDates ? currentYear + 10 : currentYear}
        weekdayLabelFormat="short"
        locale={ptBR}
        numberOfMonths={1}
        disabled={allowFutureDates ? undefined : (day) => day > today}
      />

      <Separator />

      <div className="flex items-center justify-end gap-2 px-1">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="max-lg:h-11"
          onClick={cancel}
        >
          {labels.discard}
        </Button>
        <Button
          type="button"
          size="sm"
          className="max-lg:h-11"
          disabled={!draftRange?.from}
          onClick={handleConfirm}
        >
          {labels.apply}
        </Button>
      </div>
    </div>
  );
}
