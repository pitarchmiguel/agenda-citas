"use client";

import { MessageCircle } from "lucide-react";
import type { AppointmentWithRelations } from "@/lib/supabase/database.types";
import { useAppointmentSheet } from "./appointment-sheet-provider";
import { ClientAvatar } from "@/components/common/client-avatar";
import { StatusBadge } from "@/components/common/status-badge";
import { fmtTime, ucfirst } from "@/lib/format";
import { serviceColor } from "./appointment-sheet";
import { cn } from "@/lib/utils";

export function AppointmentRow({ a, timezone, showDate }: { a: AppointmentWithRelations; timezone: string; showDate?: string }) {
  const { openEdit } = useAppointmentSheet();
  const muted = a.status === "cancelled" || a.status === "no_show";
  return (
    <button
      type="button"
      onClick={() => openEdit(a)}
      className={cn(
        "group flex w-full items-center gap-3 rounded-xl border bg-card px-3 py-2.5 text-left transition-all hover:border-primary/30 hover:shadow-sm active:scale-[0.995]",
        muted && "opacity-60",
      )}
    >
      <div className="flex w-12 shrink-0 flex-col items-center">
        <span className="text-sm font-semibold tabular-nums">{fmtTime(a.starts_at, timezone)}</span>
        <span className="text-[11px] tabular-nums text-muted-foreground">{fmtTime(a.ends_at, timezone)}</span>
      </div>
      <span className={cn("h-9 w-1 shrink-0 rounded-full", serviceColor(a.service?.color ?? "gray"))} />
      <ClientAvatar name={a.client?.full_name ?? "?"} className="size-9" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{a.client?.full_name ?? "Cliente eliminado"}</p>
        <p className="truncate text-xs text-muted-foreground">
          {showDate && <span>{ucfirst(showDate)} · </span>}
          {a.service?.name ?? "Sin servicio"}
          {a.notes && <span className="text-muted-foreground/70"> · {a.notes}</span>}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {a.source === "whatsapp" && <MessageCircle className="size-3.5 text-whatsapp" />}
        <StatusBadge status={a.status} />
      </div>
    </button>
  );
}
