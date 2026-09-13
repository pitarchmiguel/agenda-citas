"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Ban, Loader2 } from "lucide-react";
import { createBlockAction } from "@/app/actions/blocks";
import { ResponsiveSheet } from "@/components/common/responsive-sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DayStrip } from "./day-strip";
import { fmtDate, toDateKey, ucfirst, zonedToUtc } from "@/lib/format";

function addMinutes(hhmm: string, minutes: number) {
  const [h, m] = hhmm.split(":").map(Number);
  const total = Math.min(23 * 60 + 59, (h ?? 0) * 60 + (m ?? 0) + minutes);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

export function BlockSheet({
  open,
  onOpenChange,
  timezone,
  initialDate,
  initialTime,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  timezone: string;
  initialDate?: string;
  initialTime?: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [dateKey, setDateKey] = useState(initialDate ?? toDateKey(new Date(), timezone));
  const [from, setFrom] = useState(initialTime ?? "09:00");
  const [to, setTo] = useState(addMinutes(initialTime ?? "09:00", 60));
  const [title, setTitle] = useState("");

  const valid = from < to;

  const submit = () =>
    start(async () => {
      const res = await createBlockAction({
        startsAt: zonedToUtc(dateKey, from, timezone).toISOString(),
        endsAt: zonedToUtc(dateKey, to, timezone).toISOString(),
        title: title || undefined,
      });
      if (!res.ok) return void toast.error(res.error);
      toast.success("Hueco bloqueado", { description: `${ucfirst(fmtDate(dateKey + "T12:00:00", timezone, "EEE d MMM"))} · ${from}–${to}` });
      onOpenChange(false);
      router.refresh();
    });

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Bloquear hueco"
      description="No se ofrecerán citas en este tramo. Se copia a Google Calendar si está conectado."
      footer={
        <Button size="lg" className="w-full" onClick={submit} disabled={!valid || pending}>
          {pending ? <Loader2 className="animate-spin" /> : <Ban data-icon="inline-start" />} Bloquear
        </Button>
      }
    >
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <Label className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Día</Label>
          <DayStrip value={dateKey} onChange={setDateKey} timezone={timezone} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="b-from">Desde</Label>
            <Input id="b-from" type="time" step={300} value={from} onChange={(e) => { setFrom(e.target.value); if (e.target.value >= to) setTo(addMinutes(e.target.value, 30)); }} className="h-10 tabular-nums" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="b-to">Hasta</Label>
            <Input id="b-to" type="time" step={300} value={to} onChange={(e) => setTo(e.target.value)} className="h-10 tabular-nums" />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {[30, 60, 120, 240].map((m) => (
            <button key={m} type="button" onClick={() => setTo(addMinutes(from, m))} className="rounded-full border bg-card px-3 py-1 text-xs font-medium hover:bg-muted">
              {m < 60 ? `${m} min` : `${m / 60} h`}
            </button>
          ))}
          <button type="button" onClick={() => { setFrom("00:00"); setTo("23:59"); }} className="rounded-full border bg-card px-3 py-1 text-xs font-medium hover:bg-muted">
            Todo el día
          </button>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="b-title">Motivo</Label>
          <Input id="b-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Opcional: reunión, descanso, vacaciones…" className="h-10" />
        </div>
        {!valid && <p className="text-sm text-destructive">La hora de fin debe ser posterior a la de inicio.</p>}
      </div>
    </ResponsiveSheet>
  );
}
