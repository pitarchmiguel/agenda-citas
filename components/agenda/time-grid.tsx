"use client";

import { useEffect, useMemo, useState } from "react";
import { format, parseISO } from "date-fns";
import { es } from "date-fns/locale";
import { formatInTimeZone } from "date-fns-tz";
import { Lock, Plus, CalendarPlus, Ban } from "lucide-react";
import type { AppointmentWithRelations, BlockedSlot, OpeningHours } from "@/lib/supabase/database.types";
import { fmtTime } from "@/lib/format";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { StatusDot } from "@/components/common/status-badge";
import { serviceColor } from "./appointment-sheet";
import { cn } from "@/lib/utils";

const CELL_MINUTES = 30;

export type SlotAction = "appointment" | "block";

type Props = {
  days: string[];
  timezone: string;
  byDay: Map<string, AppointmentWithRelations[]>;
  blocksByDay: Map<string, BlockedSlot[]>;
  todayKey: string;
  hours: OpeningHours;
  compact?: boolean;
  onSlotPick: (dateKey: string, time: string, action: SlotAction) => void;
  onAppointmentClick: (a: AppointmentWithRelations) => void;
  onBlockClick: (b: BlockedSlot) => void;
  onDayClick?: (dateKey: string) => void;
};

function toMinutes(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

function localMinutes(iso: string, tz: string) {
  return toMinutes(formatInTimeZone(new Date(iso), tz, "HH:mm"));
}

function isoDay(dateKey: string) {
  const d = parseISO(dateKey).getDay();
  return d === 0 ? 7 : d;
}

export function TimeGrid({ days, timezone, byDay, blocksByDay, todayKey, hours, compact = false, onSlotPick, onAppointmentClick, onBlockClick, onDayClick }: Props) {
  const HOUR_PX = compact ? 56 : 64;
  const CELL_PX = (HOUR_PX * CELL_MINUTES) / 60;

  // Rango horario visible: horario de apertura ± citas fuera de él
  const { startHour, endHour } = useMemo(() => {
    let min = Infinity;
    let max = -Infinity;
    const extend = (a: number, b: number) => {
      min = Math.min(min, a);
      max = Math.max(max, b);
    };
    for (const ranges of Object.values(hours)) for (const [a, b] of ranges) extend(toMinutes(a), toMinutes(b));
    for (const day of days) {
      for (const a of byDay.get(day) ?? []) extend(localMinutes(a.starts_at, timezone), localMinutes(a.ends_at, timezone));
      for (const b of blocksByDay.get(day) ?? []) if (!b.all_day) extend(localMinutes(b.starts_at, timezone), localMinutes(b.ends_at, timezone));
    }
    if (!Number.isFinite(min)) extend(8 * 60, 20 * 60);
    return { startHour: Math.max(0, Math.floor(min / 60)), endHour: Math.min(24, Math.ceil(max / 60) || 20) };
  }, [hours, days, byDay, blocksByDay, timezone]);

  const totalMinutes = (endHour - startHour) * 60;
  const bodyHeight = (totalMinutes / 60) * HOUR_PX;
  const cells = totalMinutes / CELL_MINUTES;
  const y = (minutes: number) => ((minutes - startHour * 60) / 60) * HOUR_PX;

  const [pick, setPick] = useState<{ dateKey: string; time: string; top: number } | null>(null);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);
  const nowMinutes = localMinutes(now.toISOString(), timezone);
  const gmt = formatInTimeZone(now, timezone, "O");

  return (
    <div className="overflow-hidden rounded-2xl border bg-card">
      <div className="max-h-[calc(100dvh-13rem)] overflow-auto">
        <div className={cn("grid", days.length > 1 && "min-w-[640px]")} style={{ gridTemplateColumns: `${compact ? 48 : 60}px repeat(${days.length}, minmax(0, 1fr))` }}>
          {/* Cabecera */}
          <div className="sticky top-0 z-20 flex items-end justify-center border-b border-r bg-card pb-2 text-[11px] text-muted-foreground">{gmt}</div>
          {days.map((k) => {
            const d = parseISO(k);
            const isToday = k === todayKey;
            const count = (byDay.get(k) ?? []).filter((a) => a.status === "pending" || a.status === "confirmed").length;
            return (
              <button
                key={k}
                type="button"
                onClick={() => onDayClick?.(k)}
                className={cn(
                  "sticky top-0 z-20 flex h-[68px] items-center justify-center gap-2 border-b border-r bg-card px-1 text-left last:border-r-0",
                  onDayClick && "hover:bg-muted/40",
                )}
              >
                <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{format(d, "EEE", { locale: es }).replace(".", "")}</span>
                <span
                  className={cn(
                    "flex size-8 items-center justify-center rounded-full text-base font-bold tabular-nums",
                    isToday && "bg-primary text-primary-foreground",
                  )}
                >
                  {format(d, "d")}
                </span>
                {!compact && (
                  <span className="hidden text-xs whitespace-nowrap text-muted-foreground xl:inline">
                    {count} {count === 1 ? "cita" : "citas"}
                  </span>
                )}
              </button>
            );
          })}

          {/* Columna de horas */}
          <div className="relative border-r" style={{ height: bodyHeight }}>
            {Array.from({ length: endHour - startHour }, (_, i) => (
              <div key={i} className={cn("absolute right-2 text-[11px] tabular-nums text-muted-foreground", i === 0 ? "top-1" : "-translate-y-1/2")} style={i === 0 ? undefined : { top: i * HOUR_PX }}>
                {`${String(startHour + i).padStart(2, "0")}:00`}
              </div>
            ))}
          </div>

          {/* Columnas de días */}
          {days.map((k) => {
            const ranges = hours[String(isoDay(k))] ?? [];
            const closed: [number, number][] = [];
            let cursor = startHour * 60;
            for (const [a, b] of [...ranges].sort()) {
              const s = toMinutes(a);
              if (s > cursor) closed.push([cursor, s]);
              cursor = Math.max(cursor, toMinutes(b));
            }
            if (cursor < endHour * 60) closed.push([cursor, endHour * 60]);

            const items = byDay.get(k) ?? [];
            const blocks = blocksByDay.get(k) ?? [];
            const isToday = k === todayKey;

            return (
              <div key={k} className="relative border-r last:border-r-0" style={{ height: bodyHeight }}>
                {/* Horas cerradas */}
                {closed.map(([a, b]) => (
                  <div key={a} className="pointer-events-none absolute inset-x-0 bg-muted/50" style={{ top: y(a), height: y(b) - y(a) }} />
                ))}
                {/* Líneas de hora y media hora */}
                {Array.from({ length: cells }, (_, i) => (
                  <div key={i} className={cn("pointer-events-none absolute inset-x-0 border-t", i % 2 === 1 ? "border-border/50" : "border-border")} style={{ top: i * CELL_PX }} />
                ))}
                {/* Celdas clicables */}
                {Array.from({ length: cells }, (_, i) => {
                  const minutes = startHour * 60 + i * CELL_MINUTES;
                  const time = `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
                  const active = pick?.dateKey === k && pick.time === time;
                  return (
                    <button
                      key={i}
                      type="button"
                      aria-label={`Añadir o bloquear a las ${time}`}
                      onClick={() => setPick({ dateKey: k, time, top: i * CELL_PX })}
                      className={cn("group absolute inset-x-0 flex items-center justify-center transition-colors hover:bg-accent/50", active && "bg-accent/60")}
                      style={{ top: i * CELL_PX, height: CELL_PX }}
                    >
                      {!compact && (
                        <span className={cn("pointer-events-none inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-card px-2 py-1 text-xs font-medium text-primary opacity-0 shadow-sm ring-1 ring-primary/20 transition-opacity group-hover:opacity-100", active && "opacity-100")}>
                          <Plus className="size-3.5" /> <span className="hidden xl:inline">Añadir o bloquear</span>
                        </span>
                      )}
                    </button>
                  );
                })}

                {/* Popover de acción */}
                {pick?.dateKey === k && (
                  <Popover open onOpenChange={(o) => !o && setPick(null)}>
                    <PopoverAnchor asChild>
                      <div className="pointer-events-none absolute inset-x-0" style={{ top: pick.top, height: CELL_PX }} />
                    </PopoverAnchor>
                    <PopoverContent align="center" side={compact ? "bottom" : "right"} className="w-56 p-1.5">
                      <p className="px-2 py-1.5 text-xs text-muted-foreground">
                        {format(parseISO(k), "EEE d MMM", { locale: es })} · {pick.time}
                      </p>
                      <button
                        type="button"
                        className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm hover:bg-accent"
                        onClick={() => {
                          const p = pick;
                          setPick(null);
                          onSlotPick(p.dateKey, p.time, "appointment");
                        }}
                      >
                        <CalendarPlus className="size-4 text-primary" /> Nueva cita
                      </button>
                      <button
                        type="button"
                        className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm hover:bg-accent"
                        onClick={() => {
                          const p = pick;
                          setPick(null);
                          onSlotPick(p.dateKey, p.time, "block");
                        }}
                      >
                        <Ban className="size-4 text-muted-foreground" /> Bloquear hueco
                      </button>
                    </PopoverContent>
                  </Popover>
                )}

                {/* Bloqueos */}
                {blocks.map((b) => {
                  const top = b.all_day ? 0 : y(localMinutes(b.starts_at, timezone));
                  const bottom = b.all_day ? bodyHeight : y(localMinutes(b.ends_at, timezone));
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => onBlockClick(b)}
                      title={b.title ?? "Bloqueado"}
                      className="absolute inset-x-1 z-10 flex items-start gap-1 overflow-hidden rounded-md border border-dashed border-muted-foreground/40 bg-[repeating-linear-gradient(135deg,var(--muted)_0_6px,transparent_6px_12px)] px-1.5 py-1 text-left text-[11px] text-muted-foreground hover:border-muted-foreground"
                      style={{ top: Math.max(0, top), height: Math.max(CELL_PX / 2, Math.min(bodyHeight, bottom) - Math.max(0, top)) }}
                    >
                      <Lock className="mt-0.5 size-3 shrink-0" />
                      <span className="truncate">{b.title ?? (b.source === "manual" ? "Bloqueado" : "Ocupado")}</span>
                    </button>
                  );
                })}

                {/* Citas */}
                {items.map((a) => {
                  const top = y(localMinutes(a.starts_at, timezone));
                  const height = Math.max(CELL_PX - 4, y(localMinutes(a.ends_at, timezone)) - top - 2);
                  const muted = a.status === "cancelled" || a.status === "no_show";
                  return (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => onAppointmentClick(a)}
                      className={cn(
                        "absolute inset-x-1 z-10 flex flex-col justify-center overflow-hidden rounded-md border border-border/70 bg-card px-1.5 py-0.5 text-left shadow-sm transition-shadow hover:shadow-md",
                        muted && "opacity-50",
                      )}
                      style={{ top: top + 1, height }}
                    >
                      <span className={cn("absolute inset-y-1 left-0 w-1 rounded-full", serviceColor(a.service?.color ?? "gray"))} />
                      {height < 44 ? (
                        <span className="ml-1.5 flex min-w-0 items-center gap-1.5 text-xs leading-tight">
                          <span className="shrink-0 tabular-nums text-muted-foreground">{fmtTime(a.starts_at, timezone)}</span>
                          <span className="truncate font-semibold">{a.client?.full_name}</span>
                          <StatusDot status={a.status} className="ml-auto shrink-0" />
                        </span>
                      ) : (
                        <>
                          <span className="ml-1.5 flex items-center gap-1 text-[11px] tabular-nums text-muted-foreground">
                            {fmtTime(a.starts_at, timezone)}
                            <StatusDot status={a.status} className="ml-auto" />
                          </span>
                          <span className="ml-1.5 truncate text-xs font-semibold leading-tight">{a.client?.full_name}</span>
                          {height > 60 && <span className="ml-1.5 truncate text-[11px] text-muted-foreground">{a.service?.name}</span>}
                        </>
                      )}
                    </button>
                  );
                })}

                {/* Línea de hora actual */}
                {isToday && nowMinutes >= startHour * 60 && nowMinutes <= endHour * 60 && (
                  <div className="pointer-events-none absolute inset-x-0 z-20 flex items-center" style={{ top: y(nowMinutes) }}>
                    <span className="-ml-1 size-2 rounded-full bg-primary" />
                    <span className="h-px flex-1 bg-primary" />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
