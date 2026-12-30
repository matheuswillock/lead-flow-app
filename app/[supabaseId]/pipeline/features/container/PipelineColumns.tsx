'use client';

import Link from "next/link";
import { useParams } from "next/navigation";
import { ColumnDef } from "@tanstack/react-table-v8";
import { Badge } from "@/components/reui/badge";
import { Button } from "@/components/reui/button";
import { AvatarFallback, AvatarImage, Avatar } from "@/components/ui/avatar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/reui/tooltip";
import { GripVertical, MessageCircle, Phone } from "lucide-react";
import { Lead } from "../context/PipelineTypes";
import { formatDate } from "../context/PipelineContext";
import { DraftLeadIndicator } from "@/app/[supabaseId]/components/DraftLeadIndicator";
import { LeadStatusBadge } from "@/components/lead-status-badge";
import { isDraftLead } from "@/lib/lead-status";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { maskPhone, normalizeLeadPhoneDigits } from "@/lib/masks";
import { getHealthPlanLabel } from "@/lib/healthPlanLabels";
import { formatIntimezone } from "@/lib/dates"
import { useOptionalFeatureAccess } from "@/app/context/FeatureAccessContext";
import { FEATURE_SLUGS } from "@/lib/features/feature-slugs";
import { resolveWhatsAppDestinationUrl } from "@/lib/whatsapp-studio/share-link";

function PipelinePhoneWhatsAppLink({ leadId, phone }: { leadId: string; phone: string }) {
  const params = useParams<{ supabaseId?: string }>();
  const featureAccess = useOptionalFeatureAccess();
  const useWhatsAppStudio = featureAccess?.hasAccess(FEATURE_SLUGS.WHATSAPP) ?? false;
  const normalized = normalizeLeadPhoneDigits(phone);
  if (!normalized) return null;

  const destination = resolveWhatsAppDestinationUrl({
    useWhatsAppStudio,
    supabaseId: params?.supabaseId,
    leadId,
    phone: normalized,
  });
  const className =
    "flex shrink-0 items-center justify-center max-lg:size-11 text-green-600 hover:text-green-700";

  if (destination.isInternal) {
    return (
      <Link
        href={destination.href}
        onClick={(e) => e.stopPropagation()}
        className={className}
        aria-label="Abrir no WhatsApp"
      >
        <MessageCircle className="h-3.5 w-3.5" />
      </Link>
    );
  }

  return (
    <a
      href={destination.href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
      className={className}
      aria-label="Abrir no WhatsApp"
    >
      <MessageCircle className="h-3.5 w-3.5" />
    </a>
  );
}

const headerButtonClass = "h-8 max-lg:h-11 px-2 hover:bg-accent w-full justify-center";
const formatCurrency = (value: number | null | undefined) => {
  if (value === null || value === undefined) return "-";
  const numeric = Number(value);
  if (Number.isNaN(numeric)) return "-";
  return numeric.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
};

// Componente para o drag handle
function DragHandle({ id }: { id: string }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div ref={setNodeRef} style={style}>
      <Button
        {...attributes}
        {...listeners}
        variant="ghost"
        size="icon"
        className="size-8 max-lg:size-11 p-0 cursor-grab active:cursor-grabbing"
      >
        <GripVertical className="h-4 w-4 text-muted-foreground" />
        <span className="sr-only">Arrastar para reordenar</span>
      </Button>
    </div>
  );
}

// Função para formatar data de reunião
function formatMeetingDate(dateString: string | null, tz: string): string {
  if (!dateString) return "-";
  
  try {
    const date = new Date(dateString);
    return formatIntimezone(date, "dd/MM/yyyy HH:mm", tz);
  } catch {
    return dateString;
  }
}

/**
 * Prioridade de cada coluna por largura de tela: nome e status sempre; o resto some primeiro nas
 * telas estreitas em vez de criar rolagem lateral. O lead completo abre ao clicar na linha.
 */
export const PIPELINE_COLUMN_SCREEN_CLASS: Readonly<Record<string, string>> = {
  drag: "hidden md:table-cell",
  phone: "hidden sm:table-cell",
  assignedTo: "hidden md:table-cell",
  meetingDate: "hidden md:table-cell",
  currentValue: "hidden lg:table-cell",
  email: "hidden lg:table-cell",
  ticket: "hidden xl:table-cell",
  closerId: "hidden xl:table-cell",
  currentHealthPlan: "hidden 2xl:table-cell",
  createdAt: "hidden 2xl:table-cell",
  updatedAt: "hidden 2xl:table-cell",
  leadCode: "hidden 2xl:table-cell",
  contacts: "hidden 2xl:table-cell",
};

interface ColumnsProps {
  statusLabels: Record<string, string>;
  onRowClick: (lead: Lead) => void;
  onOpenContacts: (lead: Lead) => void;
  tz: string;
}

export const createColumns = ({
  statusLabels,
  onRowClick,
  onOpenContacts,
  tz,
}: ColumnsProps): ColumnDef<Lead>[] => [
  {
    id: "drag",
    header: () => null,
    cell: ({ row }) => <DragHandle id={row.original.id} />,
    size: 40,
    enableSorting: false,
    enableHiding: false,
  },
  {
    accessorKey: "name",
    meta: { label: "Nome" },
    header: ({ column }) => {
      return (
        <Button
          variant="ghost"
          onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          className={headerButtonClass}
        >
          Nome
          <span className="ml-2">
            {column.getIsSorted() === "asc" ? "↑" : column.getIsSorted() === "desc" ? "↓" : "↕"}
          </span>
        </Button>
      )
    },
    cell: ({ row }) => {
      return (
        <div
          className="font-medium cursor-pointer hover:underline"
          onClick={() => onRowClick(row.original)}
        >
          {row.getValue("name")}
        </div>
      )
    },
  },
  {
    accessorKey: "leadCode",
    meta: { label: "ID" },
    header: ({ column }) => {
      return (
        <Button
          variant="ghost"
          onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          className={headerButtonClass}
        >
          ID
          <span className="ml-2">
            {column.getIsSorted() === "asc" ? "↑" : column.getIsSorted() === "desc" ? "↓" : "↕"}
          </span>
        </Button>
      )
    },
    cell: ({ row }) => {
      return <div className="text-sm">{row.getValue("leadCode") || "-"}</div>
    },
  },
  {
    accessorKey: "email",
    meta: { label: "Email" },
    header: ({ column }) => {
      return (
        <Button
          variant="ghost"
          onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          className="h-8 max-lg:h-11 px-2 hover:bg-accent"
        >
          Email
          <span className="ml-2">
            {column.getIsSorted() === "asc" ? "↑" : column.getIsSorted() === "desc" ? "↓" : "↕"}
          </span>
        </Button>
      )
    },
    cell: ({ row }) => {
      return <div>{row.getValue("email") || "-"}</div>
    },
  },
  {
    accessorKey: "phone",
    meta: { label: "Telefone" },
    header: ({ column }) => {
      return (
        <Button
          variant="ghost"
          onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          className={headerButtonClass}
        >
          Telefone
          <span className="ml-2">
            {column.getIsSorted() === "asc" ? "↑" : column.getIsSorted() === "desc" ? "↓" : "↕"}
          </span>
        </Button>
      )
    },
    cell: ({ row }) => {
      const phone = row.getValue("phone") as string
      if (!phone) return <div className="text-muted-foreground">-</div>

      return (
        <div className="flex items-center gap-1.5">
          <span
            className="cursor-pointer hover:underline"
            onClick={() => onRowClick(row.original)}
          >
            {maskPhone(phone)}
          </span>
          <PipelinePhoneWhatsAppLink leadId={row.original.id} phone={phone} />
        </div>
      )
    },
  },
  {
    id: "contacts",
    accessorKey: "contactCount",
    meta: { label: "Contatos" },
    header: ({ column }) => {
      return (
        <Button
          variant="ghost"
          onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          className={headerButtonClass}
        >
          <Phone className="mr-1 h-3.5 w-3.5" />
          Contatos
          <span className="ml-2">
            {column.getIsSorted() === "asc" ? "↑" : column.getIsSorted() === "desc" ? "↓" : "↕"}
          </span>
        </Button>
      )
    },
    cell: ({ row }) => {
      const count = (row.original.contactCount ?? 0)
      return (
        <Tooltip>
          <TooltipTrigger asChild>
            <div
              className="flex justify-center cursor-pointer"
              onClick={(e) => {
                e.stopPropagation()
                onOpenContacts(row.original)
              }}
            >
              <Badge
                variant={count > 0 ? "secondary" : "outline"}
                className="min-w-[1.75rem] justify-center text-xs"
              >
                {count}
              </Badge>
            </div>
          </TooltipTrigger>
          <TooltipContent>
            <p>Ver contatos</p>
          </TooltipContent>
        </Tooltip>
      )
    },
  },
  {
    accessorKey: "currentHealthPlan",
    meta: { label: "Plano atual" },
    header: ({ column }) => {
      return (
        <Button
          variant="ghost"
          onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          className={headerButtonClass}
        >
          Plano atual
          <span className="ml-2">
            {column.getIsSorted() === "asc" ? "↑" : column.getIsSorted() === "desc" ? "↓" : "↕"}
          </span>
        </Button>
      )
    },
    cell: ({ row }) => {
      const plan = row.getValue("currentHealthPlan") as Lead["currentHealthPlan"]
      return <div className="text-sm">{getHealthPlanLabel(plan) || "-"}</div>
    },
  },
  {
    accessorKey: "currentValue",
    meta: { label: "Valor atual" },
    header: ({ column }) => {
      return (
        <Button
          variant="ghost"
          onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          className={headerButtonClass}
        >
          Valor atual
          <span className="ml-2">
            {column.getIsSorted() === "asc" ? "↑" : column.getIsSorted() === "desc" ? "↓" : "↕"}
          </span>
        </Button>
      )
    },
    cell: ({ row }) => {
      const value = row.getValue("currentValue") as Lead["currentValue"]
      return <div className="text-sm">{formatCurrency(value)}</div>
    },
  },
  {
    accessorKey: "status",
    meta: { label: "Status" },
    header: ({ column }) => {
      return (
        <Button
          variant="ghost"
          onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          className={headerButtonClass}
        >
          Status
          <span className="ml-2">
            {column.getIsSorted() === "asc" ? "↑" : column.getIsSorted() === "desc" ? "↓" : "↕"}
          </span>
        </Button>
      )
    },
    cell: ({ row }) => {
      const lead = row.original;
      if (isDraftLead(lead)) {
        return <DraftLeadIndicator />;
      }
      const status = row.getValue("status") as string;
      return <LeadStatusBadge status={status} label={statusLabels[status]} />;
    },
    filterFn: (row, id, value) => {
      return value.includes(row.getValue(id))
    },
  },
  {
    accessorKey: "ticket",
    meta: { label: "Ticket" },
    header: ({ column }) => {
      return (
        <Button
          variant="ghost"
          onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          className={headerButtonClass}
        >
          Ticket
          <span className="ml-2">
            {column.getIsSorted() === "asc" ? "↑" : column.getIsSorted() === "desc" ? "↓" : "↕"}
          </span>
        </Button>
      )
    },
    cell: ({ row }) => {
      const ticket = row.getValue("ticket") as Lead["ticket"]
      return <div className="text-sm">{formatCurrency(ticket)}</div>
    },
  },
  {
    accessorKey: "assignedTo",
    meta: { label: "Responsável" },
    header: ({ column }) => {
      return (
        <Button
          variant="ghost"
          onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          className={headerButtonClass}
        >
          Responsável
          <span className="ml-2">
            {column.getIsSorted() === "asc" ? "↑" : column.getIsSorted() === "desc" ? "↓" : "↕"}
          </span>
        </Button>
      )
    },
    cell: ({ row }) => {
      const lead = row.original
      if (!lead.assignee) {
        return <span className="text-muted-foreground">-</span>
      }

      const assigneeLabel = lead.assignee.fullName || lead.assignee.email

      return (
        <Tooltip>
          <TooltipTrigger asChild>
            <div className="inline-flex cursor-default justify-center w-full">
              <Avatar className="size-6">
                <AvatarImage src={lead.assignee.avatarUrl || undefined} alt={assigneeLabel} />
                <AvatarFallback className="text-xs">
                  {assigneeLabel
                    .split(" ")
                    .map((n) => n[0])
                    .join("")
                    .toUpperCase()
                    .slice(0, 2)}
                </AvatarFallback>
              </Avatar>
            </div>
          </TooltipTrigger>
          <TooltipContent>
            <p>{assigneeLabel}</p>
          </TooltipContent>
        </Tooltip>
      )
    },
    accessorFn: (row) => row.assignee?.fullName || row.assignee?.email || "",
    filterFn: (row, id, value) => {
      return value.includes(row.original.assignee?.id || "")
    },
  },
  {
    accessorKey: "closerId",
    meta: { label: "Closer" },
    header: ({ column }) => {
      return (
        <Button
          variant="ghost"
          onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          className={headerButtonClass}
        >
          Closer
          <span className="ml-2">
            {column.getIsSorted() === "asc" ? "↑" : column.getIsSorted() === "desc" ? "↓" : "↕"}
          </span>
        </Button>
      )
    },
    cell: ({ row }) => {
      const lead = row.original
      if (!lead.closer) {
        return <span className="text-muted-foreground">-</span>
      }

      const closerLabel = lead.closer.fullName || lead.closer.email

      return (
        <Tooltip>
          <TooltipTrigger asChild>
            <div className="inline-flex cursor-default justify-center w-full">
              <Avatar className="size-6">
                <AvatarImage src={lead.closer.avatarUrl || undefined} alt={closerLabel} />
                <AvatarFallback className="text-xs">
                  {closerLabel
                    .split(" ")
                    .map((n) => n[0])
                    .join("")
                    .toUpperCase()
                    .slice(0, 2)}
                </AvatarFallback>
              </Avatar>
            </div>
          </TooltipTrigger>
          <TooltipContent>
            <p>{closerLabel}</p>
          </TooltipContent>
        </Tooltip>
      )
    },
    accessorFn: (row) => row.closer?.fullName || row.closer?.email || "",
    filterFn: (row, id, value) => {
      return value.includes(row.original.closer?.id || "")
    },
  },
  {
    accessorKey: "meetingDate",
    meta: { label: "Reunião" },
    header: ({ column }) => {
      return (
        <Button
          variant="ghost"
          onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          className={headerButtonClass}
        >
          Reunião
          <span className="ml-2">
            {column.getIsSorted() === "asc" ? "↑" : column.getIsSorted() === "desc" ? "↓" : "↕"}
          </span>
        </Button>
      )
    },
    cell: ({ row }) => {
      return <div className="text-sm">{formatMeetingDate(row.getValue("meetingDate"), tz)}</div>
    },
  },
  {
    accessorKey: "createdAt",
    meta: { label: "Criado em" },
    header: ({ column }) => {
      return (
        <Button
          variant="ghost"
          onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          className={headerButtonClass}
        >
          Criado em
          <span className="ml-2">
            {column.getIsSorted() === "asc" ? "↑" : column.getIsSorted() === "desc" ? "↓" : "↕"}
          </span>
        </Button>
      )
    },
    cell: ({ row }) => {
      return <div className="text-sm">{formatDate(row.getValue("createdAt"), tz)}</div>
    },
    filterFn: (row, id, value) => {
      if (!value || !Array.isArray(value)) return true

      const rowDate = new Date(row.getValue(id) as string)
      const [startDate, endDate] = value

      if (startDate && endDate) {
        return rowDate >= startDate && rowDate <= endDate
      } else if (startDate) {
        return rowDate >= startDate
      }

      return true
    },
  },
  {
    accessorKey: "updatedAt",
    meta: { label: "Última atualização" },
    header: ({ column }) => {
      return (
        <Button
          variant="ghost"
          onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          className={headerButtonClass}
        >
          Última atualização
          <span className="ml-2">
            {column.getIsSorted() === "asc" ? "↑" : column.getIsSorted() === "desc" ? "↓" : "↕"}
          </span>
        </Button>
      )
    },
    cell: ({ row }) => {
      return <div className="text-sm">{formatDate(row.getValue("updatedAt"), tz)}</div>
    },
  },
]
