"use client";

import { useEffect, useState } from "react";
import { formatInTimeZone } from "date-fns-tz";
import { getSlotsAction } from "@/app/actions/appointments";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export function SlotPicker({
  dateKey,
  durationMinutes,
  timezone,
  value,
  onChange,
  ignoreAppointmentId,
  currentIso,
  loader,
}: {
  dateKey: string;
  durationMinutes: number;
  timezone: string;
  value: string | null;
  onChange: (iso: string | null) => void;
  ignoreAppointmentId?: string;
  /** Hora actual de la cita (en edición) para mostrarla aunque esté ocupada por sí misma. */
  currentIso?: string;
  /** Cargador alternativo (p. ej. página pública sin sesión). */
  loader?: (dateKey: string, durationMinutes: number) => Promise<{ ok: true; data: string[] } | { ok: false; error: string }>;
}) {
  const key = `${dateKey}|${durationMinutes}|${ignoreAppointmentId ?? ""}`;
  const [result, setResult] = useState<{ key: string; slots?: string[]; error?: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    const promise = loader ? loader(dateKey, durationMinutes) : getSlotsAction({ dateKey, durationMinutes, ignoreAppointmentId });
    promise.then((res) => {
      if (cancelled) return;
      setResult(res.ok ? { key, slots: res.data } : { key, error: res.error });
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const current = result?.key === key ? result : null;
  const error = current?.error ?? null;
  const slots = current?.slots ?? null;

  if (error) return <p className="text-sm text-destructive">{error}</p>;
  if (slots === null) {
    return (
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
        {Array.from({ length: 10 }).map((_, i) => (
          <Skeleton key={i} className="h-9 rounded-lg" />
        ))}
      </div>
    );
  }
  if (slots.length === 0) {
    return (
      <div className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
        No hay huecos libres este día para {durationMinutes} min.
      </div>
    );
  }

  // Agrupar por franja (mañana / tarde) para escanear rápido
  const groups: Record<string, string[]> = {};
  for (const iso of slots) {
    const h = Number(formatInTimeZone(new Date(iso), timezone, "H"));
    const g = h < 14 ? "Mañana" : "Tarde";
    (groups[g] ??= []).push(iso);
  }

  return (
    <div className="flex flex-col gap-3">
      {Object.entries(groups).map(([label, list]) => (
        <div key={label}>
          <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
            {list.map((iso) => {
              const active = value === iso || (currentIso === iso && !value);
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => onChange(iso)}
                  className={cn(
                    "h-9 rounded-lg border text-sm font-medium tabular-nums transition-colors",
                    active ? "border-primary bg-primary text-primary-foreground shadow-sm" : "border-border bg-card hover:border-primary/40 hover:bg-accent",
                  )}
                >
                  {formatInTimeZone(new Date(iso), timezone, "HH:mm")}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
