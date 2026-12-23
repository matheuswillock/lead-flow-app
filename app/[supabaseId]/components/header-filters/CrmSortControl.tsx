"use client";

import { ArrowUpDown } from "lucide-react";
import { Badge } from "@/components/reui/badge";
import { Button } from "@/components/reui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/reui/field";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/reui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/reui/select";
import type { LeadCustomFieldDefinitionDTO } from "@/lib/leadCustomFields/types";
import type { CustomFieldSortState } from "@/app/[supabaseId]/components/leads-filters/customFieldFilterTypes";

const SORT_NONE_VALUE = "__none";

interface CrmSortControlProps {
  definitions: LeadCustomFieldDefinitionDTO[];
  sort: CustomFieldSortState | null;
  onSortChange: (sort: CustomFieldSortState | null) => void;
}

export function CrmSortControl({
  definitions,
  sort,
  onSortChange,
}: CrmSortControlProps) {
  if (definitions.length === 0) return null;

  const activeDef = sort
    ? definitions.find((definition) => definition.id === sort.definitionId)
    : undefined;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 gap-1.5 px-2.5 max-lg:h-11"
        >
          <ArrowUpDown data-icon="inline-start" />
          Ordenar
          {activeDef ? (
            <Badge variant="secondary" className="rounded-sm px-1 font-normal">
              {activeDef.label}
            </Badge>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-64 p-4" align="start">
        <FieldGroup className="gap-3">
          <Field className="gap-1.5">
            <FieldLabel className="text-xs font-medium text-muted-foreground">
              Ordenar por campo personalizado
            </FieldLabel>
            <Select
              value={sort?.definitionId ?? SORT_NONE_VALUE}
              onValueChange={(value) => {
                if (value === SORT_NONE_VALUE) {
                  onSortChange(null);
                  return;
                }
                onSortChange({
                  definitionId: value,
                  direction: sort?.direction ?? "asc",
                });
              }}
            >
              <SelectTrigger className="h-8 max-lg:h-11">
                <SelectValue placeholder="Nenhum" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={SORT_NONE_VALUE}>Nenhum</SelectItem>
                {definitions.map((def) => (
                  <SelectItem key={def.id} value={def.id}>
                    {def.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          {sort ? (
            <Field className="gap-1.5">
              <FieldLabel className="text-xs font-medium text-muted-foreground">
                Direção
              </FieldLabel>
              <Select
                value={sort.direction}
                onValueChange={(value) =>
                  onSortChange({ ...sort, direction: value as "asc" | "desc" })
                }
              >
                <SelectTrigger className="h-8 max-lg:h-11">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="asc">Crescente</SelectItem>
                  <SelectItem value="desc">Decrescente</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          ) : null}
        </FieldGroup>
      </PopoverContent>
    </Popover>
  );
}
