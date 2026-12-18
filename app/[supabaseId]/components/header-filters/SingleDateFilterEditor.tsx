"use client";

import * as React from "react";
import { format } from "date-fns";
import { Button } from "@/components/reui/button";
import { DateRangeSelectorField } from "@/components/date-range-selector-field";
import { Separator } from "@/components/reui/separator";
import type { FilterEditorProps } from "@/components/reui/filters/filters-types";

function parseIsoDate(value: unknown): Date | undefined {
  if (typeof value !== "string" || !value) return undefined;
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return undefined;
  const parsed = new Date(year, month - 1, day);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

export function SingleDateFilterEditor({
  value,
  onValueChange,
  commit,
  cancel,
  labels,
}: FilterEditorProps<string | undefined, unknown>) {
  const [selected, setSelected] = React.useState<Date | undefined>(() =>
    parseIsoDate(value)
  );

  React.useEffect(() => {
    setSelected(parseIsoDate(value));
  }, [value]);

  return (
    <div className="flex flex-col gap-2 p-2">
      <DateRangeSelectorField
        label="Data"
        allowRange={false}
        value={selected ? { from: selected, to: selected } : undefined}
        onChange={(range) => {
          const day = range?.from;
          setSelected(day);
          const next = day ? format(day, "yyyy-MM-dd") : "";
          onValueChange(next);
          if (next) commit(next);
        }}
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
      </div>
    </div>
  );
}
