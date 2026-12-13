"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AlertTriangle, CalendarClock, Check, Clock, History, Loader2, MessageCircle, Phone, StickyNote, X } from "lucide-react";
import { AppointmentTimeline } from "./appointment-timeline";
import { createAppointmentAction, rescheduleAppointmentAction, setAppointmentStatusAction, updateAppointmentNotesAction } from "@/app/actions/appointments";
import type { Service } from "@/lib/supabase/database.types";
import { ResponsiveSheet } from "@/components/common/responsive-sheet";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { ClientAvatar } from "@/components/common/client-avatar";
import { StatusBadge } from "@/components/common/status-badge";
import { fmtDate, fmtDuration, fmtPhone, fmtPrice, fmtTime, toDateKey, ucfirst, zonedToUtc } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ClientPicker, type PickedClient } from "./client-picker";
import { DayStrip } from "./day-strip";
import { SlotPicker } from "./slot-picker";
import type { OpenNewOptions, SheetState } from "./appointment-sheet-provider";

type Props = { state: SheetState; onClose: () => void; services: Service[]; timezone: string; businessName: string };

export function AppointmentSheet(props: Props) {
  const open = props.state.mode !== "closed";
  const onOpenChange = (o: boolean) => !o && props.onClose();

  if (props.state.mode === "edit") {
    return <EditView {...props} appointment={props.state.appointment} open={open} onOpenChange={onOpenChange} />;
  }
  return (
    <NewView
      {...props}
      open={open}
      onOpenChange={onOpenChange}
      initialDate={props.state.mode === "new" ? props.state.dateKey : undefined}
      initialTime={props.state.mode === "new" ? props.state.time : undefined}
      initialClient={props.state.mode === "new" ? props.state.client : null}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Nueva cita                                                          */
/* ------------------------------------------------------------------ */
function NewView({
  open,
  onOpenChange,
  services,
  timezone,
  initialDate,
  initialTime,
  initialClient,
}: Props & { open: boolean; onOpenChange: (o: boolean) => void; initialDate?: string; initialTime?: string; initialClient?: OpenNewOptions["client"] }) {
  const router = useRouter();
  const [client, setClient] = useState<PickedClient | null>(initialClient ? { id: initialClient.id, full_name: initialClient.full_name, phone: initialClient.phone } : null);
  const [serviceId, setServiceId] = useState<string | null>(services[0]?.id ?? null);
  const [dateKey, setDateKey] = useState(initialDate ?? toDateKey(new Date(), timezone));
  const [slot, setSlot] = useState<string | null>(initialDate && initialTime ? zonedToUtc(initialDate, initialTime, timezone).toISOString() : null);
  const [notes, setNotes] = useState("");
  const [notify, setNotify] = useState(true);
  const [pending, start] = useTransition();

  const service = services.find((s) => s.id === serviceId) ?? null;
  const duration = service?.duration_minutes ?? 30;

  const changeDate = (k: string) => { setDateKey(k); setSlot(null); };
  const changeService = (id: string) => { setServiceId(id); setSlot(null); };

  const canSubmit = Boolean(client && slot) && !pending;

  const submit = () =>
    start(async () => {
      if (!client || !slot) return;
      const res = await createAppointmentAction({
        client: "id" in client ? { id: client.id } : { fullName: client.fullName, phone: client.phone },
        serviceId,
        startsAt: slot,
        durationMinutes: duration,
        notes: notes || undefined,
        notify,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Cita creada", { description: `${ucfirst(fmtDate(slot, timezone))} a las ${fmtTime(slot, timezone)}` });
      onOpenChange(false);
      router.refresh();
    });

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Nueva cita"
      footer={
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground">
            {slot ? `${ucfirst(fmtDate(slot, timezone))} · ${fmtTime(slot, timezone)}` : "Elige cliente y hora"}
          </p>
          <Button onClick={submit} disabled={!canSubmit} size="lg">
            {pending ? <Loader2 className="animate-spin" /> : <Check data-icon="inline-start" />}
            Guardar cita
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-6">
        <Section label="Cliente">
          <ClientPicker value={client} onChange={setClient} />
        </Section>

        <Section label="Servicio">
          <div className="flex flex-wrap gap-2">
            {services.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => changeService(s.id)}
                className={cn(
                  "flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm transition-colors",
                  serviceId === s.id ? "border-primary bg-accent text-accent-foreground" : "bg-card hover:bg-muted",
                )}
              >
                <span className={cn("size-2 rounded-full", serviceColor(s.color))} />
                <span className="font-medium">{s.name}</span>
                <span className="text-xs text-muted-foreground">{fmtDuration(s.duration_minutes)}</span>
              </button>
            ))}
            {services.length === 0 && <p className="text-sm text-muted-foreground">Crea servicios en Ajustes para agilizar las citas.</p>}
          </div>
        </Section>

        <Section label="Día">
          <DayStrip value={dateKey} onChange={changeDate} timezone={timezone} />
        </Section>

        <Section label="Hora">
          <SlotPicker dateKey={dateKey} durationMinutes={duration} timezone={timezone} value={slot} onChange={setSlot} />
        </Section>

        <Section label="Notas">
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Opcional. Solo visible para el equipo." rows={2} />
        </Section>

        <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border bg-card p-3">
          <div className="flex items-center gap-2.5">
            <MessageCircle className="size-4 text-whatsapp" />
            <div>
              <p className="text-sm font-medium">Avisar por WhatsApp</p>
              <p className="text-xs text-muted-foreground">Envía la confirmación de la cita al cliente</p>
            </div>
          </div>
          <Switch checked={notify} onCheckedChange={setNotify} />
        </label>
      </div>
    </ResponsiveSheet>
  );
}

/* ------------------------------------------------------------------ */
/* Editar cita                                                         */
/* ------------------------------------------------------------------ */
function EditView({
  open,
  onOpenChange,
  appointment: a,
  timezone,
}: Props & { open: boolean; onOpenChange: (o: boolean) => void; appointment: NonNullable<Extract<SheetState, { mode: "edit" }>["appointment"]> }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [rescheduling, setRescheduling] = useState(false);
  const [dateKey, setDateKey] = useState(toDateKey(a.starts_at, timezone));
  const [slot, setSlot] = useState<string | null>(null);
  const [notify, setNotify] = useState(true);
  const [notes, setNotes] = useState(a.notes ?? "");
  const [confirmCancel, setConfirmCancel] = useState(false);

  const duration = useMemo(() => Math.round((new Date(a.ends_at).getTime() - new Date(a.starts_at).getTime()) / 60000), [a]);
  const isPast = new Date(a.starts_at) < new Date();
  const active = a.status === "pending" || a.status === "confirmed";

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, okMsg: string) =>
    start(async () => {
      const res = await fn();
      if (!res.ok) {
        toast.error(res.error ?? "Error");
        return;
      }
      toast.success(okMsg);
      onOpenChange(false);
      router.refresh();
    });

  const setStatus = (status: "pending" | "confirmed" | "cancelled" | "completed" | "no_show", msg: string) =>
    run(() => setAppointmentStatusAction({ id: a.id, status, notify: status === "cancelled" ? notify : false }), msg);

  return (
    <>
      <ResponsiveSheet
        open={open}
        onOpenChange={onOpenChange}
        title="Cita"
        footer={
          rescheduling ? (
            <div className="flex items-center justify-between gap-3">
              <Button variant="ghost" onClick={() => setRescheduling(false)}>
                Cancelar
              </Button>
              <Button
                size="lg"
                disabled={!slot || pending}
                onClick={() => slot && run(() => rescheduleAppointmentAction({ id: a.id, startsAt: slot, notify }), "Cita movida")}
              >
                {pending ? <Loader2 className="animate-spin" /> : <CalendarClock data-icon="inline-start" />}
                Confirmar cambio
              </Button>
            </div>
          ) : active ? (
            <div className="grid grid-cols-2 gap-2">
              {a.status === "pending" && (
                <Button onClick={() => setStatus("confirmed", "Cita confirmada")} disabled={pending}>
                  <Check data-icon="inline-start" /> Confirmar
                </Button>
              )}
              {a.status === "confirmed" && !isPast && (
                <Button variant="outline" onClick={() => setStatus("pending", "Marcada como pendiente")} disabled={pending}>
                  Pendiente
                </Button>
              )}
              {isPast ? (
                <>
                  <Button onClick={() => setStatus("completed", "Cita completada")} disabled={pending}>
                    <Check data-icon="inline-start" /> Completada
                  </Button>
                  <Button variant="outline" onClick={() => setStatus("no_show", "Marcada como no presentado")} disabled={pending}>
                    <AlertTriangle data-icon="inline-start" /> No vino
                  </Button>
                </>
              ) : (
                <Button variant="outline" onClick={() => setRescheduling(true)} disabled={pending}>
                  <CalendarClock data-icon="inline-start" /> Mover
                </Button>
              )}
              <Button variant="destructive" className="col-span-2" onClick={() => setConfirmCancel(true)} disabled={pending}>
                <X data-icon="inline-start" /> Cancelar cita
              </Button>
            </div>
          ) : (
            <Button variant="outline" className="w-full" onClick={() => setStatus("pending", "Cita reactivada")} disabled={pending}>
              Reactivar cita
            </Button>
          )
        }
      >
        <div className="flex flex-col gap-5">
          <div className="flex items-start gap-3">
            <ClientAvatar name={a.client?.full_name ?? "?"} className="size-11" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-base font-semibold">{a.client?.full_name}</p>
              {a.client && (
                <a href={`tel:${a.client.phone}`} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
                  <Phone className="size-3.5" /> {fmtPhone(a.client.phone)}
                </a>
              )}
            </div>
            <StatusBadge status={a.status} />
          </div>

          <div className="grid gap-3 rounded-xl border bg-card p-3 text-sm">
            <Info icon={Clock} label="Cuándo">
              {ucfirst(fmtDate(a.starts_at, timezone, "EEE d MMM"))} · {fmtTime(a.starts_at, timezone)}–{fmtTime(a.ends_at, timezone)}
            </Info>
            <Info icon={CalendarClock} label="Servicio">
              {a.service ? (
                <>
                  {a.service.name} <span className="text-muted-foreground">· {fmtDuration(duration)}</span>
                  {a.service.price_cents != null && <span className="text-muted-foreground"> · {fmtPrice(a.service.price_cents)}</span>}
                </>
              ) : (
                <span className="text-muted-foreground">Sin servicio · {fmtDuration(duration)}</span>
              )}
            </Info>
          </div>

          {rescheduling ? (
            <div className="flex flex-col gap-5">
              <Section label="Nuevo día">
                <DayStrip value={dateKey} onChange={(k) => { setDateKey(k); setSlot(null); }} timezone={timezone} />
              </Section>
              <Section label="Nueva hora">
                <SlotPicker dateKey={dateKey} durationMinutes={duration} timezone={timezone} value={slot} onChange={setSlot} ignoreAppointmentId={a.id} currentIso={a.starts_at} />
              </Section>
              <NotifyToggle checked={notify} onChange={setNotify} label="Avisar del cambio por WhatsApp" />
            </div>
          ) : (
            <>
              <Section label="Notas internas" icon={StickyNote}>
                <Textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  onBlur={() => {
                    if (notes !== (a.notes ?? "")) updateAppointmentNotesAction({ id: a.id, notes }).then((r) => r.ok && router.refresh());
                  }}
                  rows={2}
                  placeholder="Añade una nota…"
                />
              </Section>
              <Section label="Registro de la cita" icon={History}>
                <AppointmentTimeline appointmentId={a.id} timezone={timezone} refreshKey={a.updated_at} />
              </Section>
              {a.client && (
                <Button variant="ghost" className="justify-start text-muted-foreground" asChild>
                  <a href={`/clientes/${a.client.id}`}>Ver ficha e historial del cliente →</a>
                </Button>
              )}
            </>
          )}
        </div>
      </ResponsiveSheet>

      <AlertDialog open={confirmCancel} onOpenChange={setConfirmCancel}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Cancelar la cita?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminará de Google Calendar y no se enviarán más recordatorios.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="py-1">
            <NotifyToggle checked={notify} onChange={setNotify} label="Avisar al cliente por WhatsApp" />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Volver</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              onClick={() => setStatus("cancelled", "Cita cancelada")}
            >
              Cancelar cita
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/* ------------------------------------------------------------------ */
function Section({ label, icon: Icon, children }: { label: string; icon?: React.ElementType; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <Label className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        {Icon && <Icon className="size-3.5" />}
        {label}
      </Label>
      {children}
    </div>
  );
}

function Info({ icon: Icon, label, children }: { icon: React.ElementType; label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="mb-0.5 flex items-center gap-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        <Icon className="size-3" /> {label}
      </p>
      <p className="font-medium">{children}</p>
    </div>
  );
}

function NotifyToggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border bg-card p-3">
      <span className="flex items-center gap-2 text-sm font-medium">
        <MessageCircle className="size-4 text-whatsapp" /> {label}
      </span>
      <Switch checked={checked} onCheckedChange={onChange} />
    </label>
  );
}

export function serviceColor(color: string) {
  const map: Record<string, string> = {
    orange: "bg-[oklch(0.65_0.19_40)]",
    teal: "bg-[oklch(0.6_0.1_178)]",
    blue: "bg-[oklch(0.6_0.13_250)]",
    violet: "bg-[oklch(0.6_0.15_300)]",
    amber: "bg-[oklch(0.75_0.14_70)]",
    rose: "bg-[oklch(0.65_0.16_10)]",
    green: "bg-[oklch(0.65_0.14_150)]",
    gray: "bg-[oklch(0.6_0.01_255)]",
  };
  return map[color] ?? map.teal;
}
