"use client";

import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { addDays, addMonths, format, isSameMonth, parseISO } from "date-fns";
import { es } from "date-fns/locale";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Ban, ChevronLeft, ChevronRight, Lock, Plus, Trash2 } from "lucide-react";
import { deleteBlockAction } from "@/app/actions/blocks";
import { TimeGrid } from "./time-grid";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import type { AppointmentWithRelations, BlockedSlot, Json } from "@/lib/supabase/database.types";
import { fmtDateTime, fmtTime, toDateKey, ucfirst } from "@/lib/format";
import { isOpenDay, parseOpeningHours } from "@/lib/availability";
import { Button } from "@/components/ui/button";
import { DayStrip } from "./day-strip";
import { NewAppointmentButton } from "./new-appointment-button";
import { useAppointmentSheet } from "./appointment-sheet-provider";
import { serviceColor } from "./appointment-sheet";
import { cn } from "@/lib/utils";
import { useIsDesktop } from "@/hooks/use-media-query";

export type AgendaViewMode = "day" | "week" | "month";

type Props = {
  dateKey: string;
  view: AgendaViewMode;
  weekStartKey: string;
  gridStartKey: string;
  timezone: string;
  appointments: AppointmentWithRelations[];
  blocks: BlockedSlot[];
  openingHours: Json;
};

const VIEW_LABEL: Record<AgendaViewMode, string> = { day: "Día", week: "Semana", month: "Mes" };

export function AgendaView({ dateKey, view, weekStartKey, gridStartKey, timezone, appointments, blocks, openingHours }: Props) {
  const router = useRouter();
  const isDesktop = useIsDesktop();
  const { openNew, openEdit, openBlock } = useAppointmentSheet();
  const hours = useMemo(() => parseOpeningHours(openingHours), [openingHours]);
  const todayKey = toDateKey(new Date(), timezone);
  const [blockToDelete, setBlockToDelete] = useState<BlockedSlot | null>(null);
  const [pending, start] = useTransition();

  // En móvil no hay vista semanal: se convierte en vista de día
  const effectiveView: AgendaViewMode = !isDesktop && view === "week" ? "day" : view;

  const go = (key: string, v: AgendaViewMode = effectiveView) => router.push(`/agenda?d=${key}&v=${v}`);
  const shift = (dir: 1 | -1) => {
    const d = parseISO(dateKey);
    const next = effectiveView === "month" ? addMonths(d, dir) : addDays(d, effectiveView === "week" ? 7 * dir : dir);
    go(format(next, "yyyy-MM-dd"));
  };

  const byDay = useMemo(() => groupByDay(appointments, (a) => a.starts_at, timezone), [appointments, timezone]);
  const blocksByDay = useMemo(() => groupByDay(blocks, (b) => b.starts_at, timezone), [blocks, timezone]);

  const weekDays = Array.from({ length: 7 }, (_, i) => format(addDays(parseISO(weekStartKey), i), "yyyy-MM-dd"));
  const current = parseISO(dateKey);
  const monthDays = useMemo(() => {
    const all = Array.from({ length: 42 }, (_, i) => addDays(parseISO(gridStartKey), i));
    // Quitar la sexta semana si cae entera en el mes siguiente
    const lastRowInMonth = all.slice(35).some((d) => isSameMonth(d, current));
    return (lastRowInMonth ? all : all.slice(0, 35)).map((d) => format(d, "yyyy-MM-dd"));
  }, [gridStartKey, current]);

  const title =
    effectiveView === "week"
      ? `${format(parseISO(weekDays[0]!), "d", { locale: es })}–${format(parseISO(weekDays[6]!), "d 'de' MMMM 'de' yyyy", { locale: es })}`
      : effectiveView === "month"
        ? ucfirst(format(current, "MMMM 'de' yyyy", { locale: es }))
        : ucfirst(format(current, "EEEE d 'de' MMMM", { locale: es }));

  const views: AgendaViewMode[] = isDesktop ? ["day", "week", "month"] : ["day", "month"];

  const onSlotPick = (k: string, time: string, action: "appointment" | "block") => {
    if (action === "appointment") openNew({ dateKey: k, time });
    else openBlock({ dateKey: k, time });
  };

  const removeBlock = () =>
    start(async () => {
      if (!blockToDelete) return;
      const res = await deleteBlockAction(blockToDelete.id);
      if (!res.ok) return void toast.error(res.error);
      toast.success("Bloqueo eliminado");
      setBlockToDelete(null);
      router.refresh();
    });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => go(todayKey)} className="h-9">
            Hoy
          </Button>
          <Button variant="ghost" size="icon" onClick={() => shift(-1)} aria-label="Anterior">
            <ChevronLeft />
          </Button>
          <Button variant="ghost" size="icon" onClick={() => shift(1)} aria-label="Siguiente">
            <ChevronRight />
          </Button>
          <div className="ml-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.15em] text-muted-foreground">Calendario</p>
            <h1 className="font-heading text-lg font-semibold tracking-tight md:text-xl">{title}</h1>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {isDesktop && effectiveView !== "month" && (
            <span className="hidden items-center gap-1.5 text-sm text-muted-foreground lg:inline-flex">
              <Plus className="size-4" /> Pulsa un hueco para añadir una cita o bloquearlo
            </span>
          )}
          <div className="flex rounded-xl border bg-muted p-1">
            {views.map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => go(dateKey, v)}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                  effectiveView === v ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {VIEW_LABEL[v]}
              </button>
            ))}
          </div>
          <Button variant="outline" onClick={() => openBlock({ dateKey })} className="hidden md:inline-flex">
            <Ban data-icon="inline-start" /> Bloquear
          </Button>
          <NewAppointmentButton dateKey={dateKey} className="hidden md:inline-flex" />
        </div>
      </div>

      {effectiveView === "day" && (
        <>
          <DayStrip value={dateKey} onChange={(k) => go(k)} timezone={timezone} />
          <TimeGrid
            days={[dateKey]}
            timezone={timezone}
            byDay={byDay}
            blocksByDay={blocksByDay}
            todayKey={todayKey}
            hours={hours}
            compact={!isDesktop}
            onSlotPick={onSlotPick}
            onAppointmentClick={openEdit}
            onBlockClick={setBlockToDelete}
          />
          {!isDesktop && (
            <Button variant="outline" onClick={() => openBlock({ dateKey })}>
              <Ban data-icon="inline-start" /> Bloquear un hueco
            </Button>
          )}
        </>
      )}
      {effectiveView === "week" && (
        <TimeGrid
          days={weekDays}
          timezone={timezone}
          byDay={byDay}
          blocksByDay={blocksByDay}
          todayKey={todayKey}
          hours={hours}
          onSlotPick={onSlotPick}
          onAppointmentClick={openEdit}
          onBlockClick={setBlockToDelete}
          onDayClick={(k) => go(k, "day")}
        />
      )}
      {effectiveView === "month" && (
        <MonthGrid
          days={monthDays}
          month={current}
          byDay={byDay}
          blocksByDay={blocksByDay}
          timezone={timezone}
          todayKey={todayKey}
          hours={hours}
          compact={!isDesktop}
          onDayClick={(k) => go(k, "day")}
        />
      )}

      <AlertDialog open={Boolean(blockToDelete)} onOpenChange={(o) => !o && setBlockToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <Lock className="size-4" /> {blockToDelete?.title ?? (blockToDelete?.source === "manual" ? "Hueco bloqueado" : "Ocupado en Google Calendar")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {blockToDelete && (
                <>
                  {blockToDelete.all_day ? "Todo el día" : `${fmtDateTime(blockToDelete.starts_at, timezone)} – ${fmtTime(blockToDelete.ends_at, timezone)}`}.{" "}
                  {blockToDelete.source === "manual"
                    ? "Si lo eliminas, volverán a ofrecerse citas en este tramo y se borrará de Google Calendar."
                    : "Este bloqueo viene de un evento de tu Google Calendar; para quitarlo, edita o borra el evento allí."}
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cerrar</AlertDialogCancel>
            {blockToDelete?.source === "manual" && (
              <AlertDialogAction className="bg-destructive text-white hover:bg-destructive/90" disabled={pending} onClick={(e) => { e.preventDefault(); removeBlock(); }}>
                <Trash2 data-icon="inline-start" /> Eliminar bloqueo
              </AlertDialogAction>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function groupByDay<T>(list: T[], key: (item: T) => string, timezone: string) {
  const map = new Map<string, T[]>();
  for (const item of list) {
    const k = toDateKey(key(item), timezone);
    (map.get(k) ?? map.set(k, []).get(k)!).push(item);
  }
  return map;
}

/* ------------------------------------------------------------------ */
type GridProps = {
  days: string[];
  byDay: Map<string, AppointmentWithRelations[]>;
  blocksByDay: Map<string, BlockedSlot[]>;
  timezone: string;
  todayKey: string;
  hours: ReturnType<typeof parseOpeningHours>;
  onDayClick: (k: string) => void;
};

/* ------------------------------------------------------------------ */
const WEEKDAYS = ["L", "M", "X", "J", "V", "S", "D"];
const WEEKDAYS_LONG = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

function MonthGrid({ days, month, byDay, blocksByDay, timezone, todayKey, hours, compact, onDayClick }: GridProps & { month: Date; compact: boolean }) {
  const { openEdit } = useAppointmentSheet();
  const maxChips = 3;

  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <div className="grid grid-cols-7 border-b bg-muted/40">
        {(compact ? WEEKDAYS : WEEKDAYS_LONG).map((w, i) => (
          <div key={w} className={cn("py-1.5 text-center text-[11px] font-medium uppercase text-muted-foreground", i >= 5 && "text-muted-foreground/70")}>
            {w}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {days.map((k, i) => {
          const d = parseISO(k);
          const inMonth = isSameMonth(d, month);
          const isToday = k === todayKey;
          const open = isOpenDay(k, hours, timezone);
          const items = (byDay.get(k) ?? []).filter((a) => a.status !== "cancelled");
          const blocks = blocksByDay.get(k) ?? [];
          const active = items.filter((a) => a.status === "pending" || a.status === "confirmed");
          const hidden = items.length - maxChips;

          return (
            <div
              key={k}
              className={cn(
                "flex min-h-16 flex-col border-b border-r p-1 md:min-h-28 md:p-1.5",
                i % 7 === 6 && "border-r-0",
                i >= days.length - 7 && "border-b-0",
                !inMonth && "bg-muted/20",
                inMonth && !open && "bg-muted/40",
              )}
            >
              <button
                type="button"
                onClick={() => onDayClick(k)}
                className={cn(
                  "mb-1 flex size-6 items-center justify-center self-start rounded-full text-xs font-semibold tabular-nums transition-colors hover:bg-muted",
                  !inMonth && "text-muted-foreground/50",
                  isToday && "bg-primary text-primary-foreground hover:bg-primary",
                )}
                aria-label={format(d, "d 'de' MMMM", { locale: es })}
              >
                {format(d, "d")}
              </button>

              {compact ? (
                <button type="button" onClick={() => onDayClick(k)} className="flex flex-1 flex-wrap content-start gap-0.5 px-0.5" aria-label={`${active.length} citas`}>
                  {active.slice(0, 6).map((a) => (
                    <span key={a.id} className={cn("size-1.5 rounded-full", serviceColor(a.service?.color ?? "gray"))} />
                  ))}
                  {blocks.length > 0 && <Lock className="size-2.5 text-muted-foreground" />}
                  {active.length > 6 && <span className="text-[9px] leading-none text-muted-foreground">+{active.length - 6}</span>}
                </button>
              ) : (
                <div className="flex flex-1 flex-col gap-0.5">
                  {items.slice(0, maxChips).map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => openEdit(a)}
                      className={cn(
                        "flex items-center gap-1 truncate rounded-md px-1 py-0.5 text-left text-[11px] leading-tight transition-colors hover:bg-accent",
                        a.status === "no_show" && "opacity-50",
                      )}
                    >
                      <span className={cn("size-1.5 shrink-0 rounded-full", serviceColor(a.service?.color ?? "gray"))} />
                      <span className="tabular-nums text-muted-foreground">{fmtTime(a.starts_at, timezone)}</span>
                      <span className="truncate font-medium">{a.client?.full_name?.split(" ")[0]}</span>
                    </button>
                  ))}
                  {hidden > 0 && (
                    <button type="button" onClick={() => onDayClick(k)} className="px-1 text-left text-[11px] text-muted-foreground hover:text-foreground">
                      +{hidden} más
                    </button>
                  )}
                  {blocks.length > 0 && items.length < maxChips && (
                    <span className="flex items-center gap-1 px-1 text-[11px] text-muted-foreground">
                      <Lock className="size-2.5" /> {blocks.length === 1 ? (blocks[0]!.title ?? "Ocupado") : `${blocks.length} bloqueos`}
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
