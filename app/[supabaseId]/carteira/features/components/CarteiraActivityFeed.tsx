"use client";

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Mail, MessageCircle, MessageSquare, Phone } from 'lucide-react';
import { toastUserError } from '@/lib/ui/to-user-toast-message';
import { Button } from '@/components/reui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/reui/select';
import { Skeleton } from '@/components/reui/skeleton';
import { Textarea } from '@/components/reui/textarea';
import { ActivityCard } from '@/components/lead-activity/ActivityCard';
import { ActivityFeedEmpty } from '@/components/lead-activity/ActivityFeedEmpty';
import { useTeamContext } from '@/app/context/TeamContext';
import { useTimezone } from '@/app/context/TimezoneContext';
import { useIsReadOnlyAccess } from '@/app/[supabaseId]/components/useIsReadOnlyAccess';
import type { LeadActivityResponseDTO } from '@/app/api/v1/leads/DTO/leadResponseDTO';
import { resolveStudioActivityAuthor } from '@/lib/lead-activities/resolveActivityAuthor';
import { isStudioAuthoredPayload } from '@/lib/studio-feed-identity';
import { API_CLIENT_BASE } from "@/lib/route-map";

const ACTIVITY_TYPES = [
  { value: 'note',     label: 'Comentário', Icon: MessageSquare },
  { value: 'call',     label: 'Ligação',    Icon: Phone },
  { value: 'whatsapp', label: 'WhatsApp',   Icon: MessageCircle },
  { value: 'email',    label: 'E-mail',     Icon: Mail },
] as const;

type ActivityTypeValue = (typeof ACTIVITY_TYPES)[number]['value'];

/** O registro do sistema chega sem autor; o nome e o ícone vêm dos dados da atividade. */
function withStudioAuthor(activity: LeadActivityResponseDTO): LeadActivityResponseDTO {
  if (activity.author || !isStudioAuthoredPayload(activity.payload)) return activity;
  return { ...activity, author: resolveStudioActivityAuthor(activity.payload) };
}

interface CarteiraActivityFeedProps {
  leadId: string | null;
  open?: boolean;
}

export function CarteiraActivityFeed({ leadId, open = true }: CarteiraActivityFeedProps) {
  const params = useParams();
  const supabaseId = params.supabaseId as string;
  const { activeTeamId } = useTeamContext();
  const { tz } = useTimezone();

  const [activities, setActivities] = useState<LeadActivityResponseDTO[]>([]);
  const isReadOnlyAccess = useIsReadOnlyAccess();
  const [activitiesLoading, setActivitiesLoading] = useState(false);
  const [activityType, setActivityType] = useState<ActivityTypeValue>('note');
  const [activityBody, setActivityBody] = useState('');
  const [activitySubmitting, setActivitySubmitting] = useState(false);

  useEffect(() => {
    if (!open || !leadId) return;
    let cancelled = false;
    setActivitiesLoading(true);
    fetch(`${API_CLIENT_BASE}/leads/${leadId}/details`, {
      headers: {
        'x-supabase-user-id': supabaseId,
        'x-team-id': activeTeamId ?? '',
      },
    })
      .then((res) => res.json())
      .then((result) => {
        if (cancelled) return;
        const acts: LeadActivityResponseDTO[] = result?.result?.lead?.activities ?? [];
        setActivities(acts);
      })
      .catch(() => {
        if (!cancelled) setActivities([]);
      })
      .finally(() => {
        if (!cancelled) setActivitiesLoading(false);
      });
    return () => { cancelled = true; };
  }, [open, leadId, supabaseId, activeTeamId]);

  const handleSubmit = async () => {
    const trimmed = activityBody.trim();
    if (!trimmed || activitySubmitting || !leadId) return;
    setActivitySubmitting(true);
    try {
      const res = await fetch(`${API_CLIENT_BASE}/leads/${leadId}/activities`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-supabase-user-id': supabaseId,
          'x-team-id': activeTeamId ?? '',
        },
        body: JSON.stringify({ type: activityType, body: trimmed, mentions: [] }),
      });
      const result = await res.json();
      if (!res.ok || !result?.isValid) {
        throw new Error(result?.errorMessages?.[0] ?? 'Erro ao registrar atividade');
      }
      const newActivity: LeadActivityResponseDTO = result.result?.activity ?? {
        id: `optimistic-${Date.now()}`,
        type: activityType,
        body: trimmed,
        payload: null,
        createdAt: new Date().toISOString(),
        reactions: [],
        author: null,
      };
      setActivities((prev) => [newActivity, ...prev]);
      setActivityBody('');
    } catch (error) {
      toastUserError(error);
    } finally {
      setActivitySubmitting(false);
    }
  };

  return (
    <div className="flex h-full flex-col gap-3">
      <div>
        <h3 className="text-base font-semibold">Feed de Atividades</h3>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Registro de criação, comentários e mudanças importantes.
        </p>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto">
        {activitiesLoading ? (
          <div className="flex flex-col gap-2">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : activities.length === 0 ? (
          <ActivityFeedEmpty />
        ) : (
          <div className="flex flex-col gap-3">
            {activities.map((activity) => (
              <ActivityCard
                key={activity.id}
                activity={withStudioAuthor(activity)}
                timezone={tz}
                supabaseId={supabaseId}
              />
            ))}
          </div>
        )}
      </div>

      {isReadOnlyAccess ? null : (
      <div className="flex flex-col gap-2 border-t pt-3">
        <Select value={activityType} onValueChange={(v) => setActivityType(v as ActivityTypeValue)}>
          <SelectTrigger className="h-9">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ACTIVITY_TYPES.map(({ value, label, Icon }) => (
              <SelectItem key={value} value={value}>
                <div className="flex items-center gap-2">
                  <Icon className="size-4 text-primary" />
                  <span>{label}</span>
                </div>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Textarea
          value={activityBody}
          onChange={(e) => setActivityBody(e.target.value)}
          placeholder="Escreva um comentário..."
          rows={2}
          className="resize-none text-sm"
        />
        <div className="flex justify-end">
          <Button
            type="button"
            size="sm"
            disabled={!activityBody.trim() || activitySubmitting}
            onClick={handleSubmit}
          >
            {activitySubmitting ? 'Registrando...' : '+ Registrar'}
          </Button>
        </div>
      </div>
      )}
    </div>
  );
}
