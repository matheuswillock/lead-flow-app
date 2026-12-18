'use client';

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { TableCell, TableRow } from "@/components/reui/table";
import { flexRender, Row } from "@tanstack/react-table-v8";
import { Lead } from "../context/PipelineTypes";
import { cn } from "@/lib/utils";
import { isDraftLead } from "@/lib/lead-status";
import { isMeetingFollowUpOverdue } from "@/lib/lead-meeting";
import { PIPELINE_COLUMN_SCREEN_CLASS } from "./PipelineColumns";

interface DraggableRowProps {
  row: Row<Lead>;
  onRowClick: (lead: Lead) => void;
  onRowHover?: (lead: Lead) => void;
}

export function DraggableRow({ row, onRowClick, onRowHover }: DraggableRowProps) {
  const {
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: row.original.id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    position: "relative" as const,
    zIndex: isDragging ? 1 : 0,
  };

  const isFollowUpOverdue = isMeetingFollowUpOverdue({
    status: row.original.status,
    meetingDate: row.original.meetingDate,
    meetingHeald: row.original.meetingHeald,
  });

  return (
    <TableRow
      ref={setNodeRef}
      style={style}
      data-state={row.getIsSelected() && "selected"}
      className={cn(
        "cursor-pointer",
        isDraftLead(row.original) && "bg-muted/40 border-l-2 border-dashed border-muted-foreground/40",
        (row.original.isLeadTimeBreached || isFollowUpOverdue) && "border-l-2 border-destructive/70 bg-destructive/10",
        row.original.proposalReviewStatus === "criticized" &&
          "border-l-2 border-semantic-danger-border bg-semantic-danger-surface/30 ring-1 ring-semantic-danger-border"
      )}
      data-draft={isDraftLead(row.original) ? "true" : "false"}
      tabIndex={0}
      aria-label={`Abrir lead ${row.original.name ?? ""}`.trim()}
      onClick={() => onRowClick(row.original)}
      onKeyDown={(event) => {
        if ((event.key === "Enter" || event.key === " ") && event.target === event.currentTarget) {
          event.preventDefault();
          onRowClick(row.original);
        }
      }}
      onMouseEnter={() => onRowHover?.(row.original)}
    >
      {row.getVisibleCells().map((cell) => (
        <TableCell
          key={cell.id}
          className={cn(
            "p-2 align-middle",
            cell.column.id === "status" ? "text-left" : "text-center",
            PIPELINE_COLUMN_SCREEN_CLASS[cell.column.id]
          )}
        >
          {flexRender(cell.column.columnDef.cell, cell.getContext())}
        </TableCell>
      ))}
    </TableRow>
  );
}
