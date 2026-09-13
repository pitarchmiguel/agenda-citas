"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Ban, CalendarClock, CalendarPlus, Check, CheckCheck, Eye, MessageCircle, MessageSquareReply, MousePointerClick, Send, UserX, type LucideIcon } from "lucide-react";
import { getAppointmentTimelineAction, type TimelineEntry } from "@/app/actions/appointments";
import { Skeleton } from "@/components/ui/skeleton";
import { fmtDate, fmtTime, toDateKey } from "@/lib/format";
import { cn } from "@/lib/utils";

const STYLE: Record<TimelineEntry["kind"], { icon: LucideIcon; color: string }> = {
  created: { icon: CalendarPlus, color: "bg-muted text-foreground" },
  sent: { icon: Send, color: "bg-status-completed-bg text-status-completed" },
  delivered: { icon: CheckCheck, color: "bg-status-completed-bg text-status-completed" },
  read: { icon: Eye, color: "bg-status-confirmed-bg text-status-confirmed" },
  failed: { icon: AlertTriangle, color: "bg-status-noshow-bg text-status-noshow" },
  reply: { icon: MessageSquareReply, color: "bg-[oklch(0.93_0.06_150)] text-[oklch(0.35_0.1_150)] dark:bg-[oklch(0.3_0.06_150)] dark:text-[oklch(0.85_0.1_150)]" },
  button: { icon: MousePointerClick, color: "bg-[oklch(0.93_0.06_150)] text-[oklch(0.35_0.1_150)] dark:bg-[oklch(0.3_0.06_150)] dark:text-[oklch(0.85_0.1_150)]" },
  confirmed: { icon: Check, color: "bg-status-confirmed-bg text-status-confirmed" },
  rescheduled: { icon: CalendarClock, color: "bg-status-pending-bg text-status-pending" },
  cancelled: { icon: Ban, color: "bg-status-cancelled-bg text-status-cancelled" },
  completed: { icon: Check, color: "bg-status-completed-bg text-status-completed" },
  no_show: { icon: UserX, color: "bg-status-noshow-bg text-status-noshow" },
  note: { icon: MessageCircle, color: "bg-muted text-muted-foreground" },
};

export function AppointmentTimeline({ appointmentId, timezone, refreshKey }: { appointmentId: string; timezone: string; refreshKey?: string }) {
  const [entries, setEntries] = useState<TimelineEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getAppointmentTimelineAction(appointmentId).then((res) => {
      if (cancelled) return;
      if (res.ok) setEntries(res.data);
      else setError(res.error);
    });
    return () => {
      cancelled = true;
    };
  }, [appointmentId, refreshKey]);

  if (error) return <p className="text-sm text-destructive">{error}</p>;
  if (!entries) {
    return (
      <div className="flex flex-col gap-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="flex gap-3">
            <Skeleton className="size-7 rounded-full" />
            <Skeleton className="h-7 flex-1" />
          </div>
        ))}
      </div>
    );
  }
  if (entries.length === 0) return <p className="text-sm text-muted-foreground">Sin actividad todavía.</p>;

  const rows = entries.map((e, i) => {
    const day = toDateKey(e.at, timezone);
    const prev = i > 0 ? toDateKey(entries[i - 1]!.at, timezone) : "";
    return { e, showDay: day !== prev };
  });
  return (
    <ol className="relative flex flex-col gap-0 border-l pl-5 ml-3">
      {rows.map(({ e, showDay }) => {
        const { icon: Icon, color } = STYLE[e.kind];
        return (
          <li key={e.id} className="relative pb-4 last:pb-0">
            {showDay && <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{fmtDate(e.at, timezone, "EEEE d 'de' MMMM")}</p>}
            <span className={cn("absolute top-0.5 -left-[31px] flex size-6 items-center justify-center rounded-full ring-4 ring-card", color)}>
              <Icon className="size-3.5" />
            </span>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium leading-snug">{e.title}</p>
                {e.detail && <p className="mt-0.5 line-clamp-3 text-xs text-muted-foreground">{e.detail}</p>}
              </div>
              <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{fmtTime(e.at, timezone)}</span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
