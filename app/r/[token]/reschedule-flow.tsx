"use client";

import { useState, useTransition } from "react";
import { CalendarCheck2, Check, Loader2 } from "lucide-react";
import { getPublicSlotsAction, publicCancelAction, publicRescheduleAction } from "@/app/actions/public";
import { DayStrip } from "@/components/agenda/day-strip";
import { SlotPicker } from "@/components/agenda/slot-picker";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { fmtDate, fmtTime, toDateKey, ucfirst } from "@/lib/format";

type Appt = { id: string; starts_at: string; ends_at: string; clientName: string; serviceName: string | null };

export function RescheduleFlow({ token, businessName, timezone, appointment: a }: { token: string; businessName: string; timezone: string; appointment: Appt }) {
  const [dateKey, setDateKey] = useState(toDateKey(a.starts_at, timezone));
  const [slot, setSlot] = useState<string | null>(null);
  const [done, setDone] = useState<"moved" | "cancelled" | null>(null);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const duration = Math.round((new Date(a.ends_at).getTime() - new Date(a.starts_at).getTime()) / 60000);

  if (done) {
    return (
      <div className="flex flex-col items-center gap-3 py-6 text-center">
        <div className="flex size-12 items-center justify-center rounded-full bg-status-confirmed-bg text-status-confirmed">
          <CalendarCheck2 className="size-6" />
        </div>
        <h1 className="font-heading text-lg font-semibold">{done === "moved" ? "¡Cita cambiada!" : "Cita cancelada"}</h1>
        <p className="text-sm text-muted-foreground">
          {done === "moved" && slot ? (
            <>
              Te esperamos el <span className="font-medium text-foreground">{fmtDate(slot, timezone)}</span> a las{" "}
              <span className="font-medium text-foreground">{fmtTime(slot, timezone)}</span>. Te llegará la confirmación por WhatsApp.
            </>
          ) : (
            "Gracias por avisar. Cuando quieras otra fecha, escríbenos por WhatsApp."
          )}
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="font-heading text-lg font-semibold">Hola {a.clientName}, elige otra fecha</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Tu cita actual{a.serviceName ? ` de ${a.serviceName}` : ""} es el {fmtDate(a.starts_at, timezone)} a las {fmtTime(a.starts_at, timezone)}.
        </p>
      </div>

      <DayStrip value={dateKey} onChange={(k) => { setDateKey(k); setSlot(null); }} timezone={timezone} days={30} />
      <SlotPicker
        dateKey={dateKey}
        durationMinutes={duration}
        timezone={timezone}
        value={slot}
        onChange={setSlot}
        loader={(dk) => getPublicSlotsAction({ token, dateKey: dk })}
      />

      {error && <p className="text-sm text-destructive">{error}</p>}

      <Button
        size="lg"
        className="h-11 w-full"
        disabled={!slot || pending}
        onClick={() =>
          start(async () => {
            if (!slot) return;
            setError(null);
            const r = await publicRescheduleAction({ token, startsAt: slot });
            if (!r.ok) return setError(r.error);
            setDone("moved");
          })
        }
      >
        {pending ? <Loader2 className="animate-spin" /> : <Check data-icon="inline-start" />}
        {slot ? `Confirmar ${ucfirst(fmtDate(slot, timezone, "EEE d"))} a las ${fmtTime(slot, timezone)}` : "Elige una hora"}
      </Button>

      <AlertDialog>
        <AlertDialogTrigger asChild>
          <button type="button" className="text-center text-sm text-muted-foreground underline-offset-4 hover:underline">
            No puedo ir, quiero cancelar la cita
          </button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Cancelar tu cita?</AlertDialogTitle>
            <AlertDialogDescription>Avisaremos a {businessName}. Podrás pedir una nueva cuando quieras.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Volver</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() =>
                start(async () => {
                  const r = await publicCancelAction({ token });
                  if (!r.ok) return setError(r.error);
                  setDone("cancelled");
                })
              }
            >
              Cancelar cita
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
