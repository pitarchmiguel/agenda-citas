"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Loader2, Plus, Save, X } from "lucide-react";
import { saveSettingsAction } from "@/app/actions/settings";
import type { Settings, OpeningHours } from "@/lib/supabase/database.types";
import { parseOpeningHours } from "@/lib/availability";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const DAYS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
const TIMEZONES = ["Europe/Madrid", "Atlantic/Canary", "Europe/Lisbon", "Europe/London", "Europe/Paris", "America/Mexico_City", "America/Bogota", "America/Argentina/Buenos_Aires"];

export function BusinessForm({ settings }: { settings: Settings }) {
  const [pending, start] = useTransition();
  const [form, setForm] = useState({
    businessName: settings.business_name,
    address: settings.address ?? "",
    phone: settings.phone ?? "",
    timezone: settings.timezone,
    slotMinutes: settings.slot_minutes,
  });
  const [hours, setHours] = useState<OpeningHours>(() => {
    const h = parseOpeningHours(settings.opening_hours);
    for (let d = 1; d <= 7; d++) h[String(d)] ??= [];
    return h;
  });

  const submit = () =>
    start(async () => {
      const res = await saveSettingsAction({ ...form, openingHours: hours });
      if (!res.ok) return void toast.error(res.error);
      toast.success("Ajustes guardados");
    });

  const setRange = (day: string, idx: number, pos: 0 | 1, value: string) =>
    setHours((h) => {
      const list = [...(h[day] ?? [])];
      const r: [string, string] = [...list[idx]!] as [string, string];
      r[pos] = value;
      list[idx] = r;
      return { ...h, [day]: list };
    });

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Negocio</CardTitle>
          <CardDescription>Aparece en los mensajes de WhatsApp y en los eventos de Google Calendar.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label="Nombre" id="b-name">
            <Input id="b-name" value={form.businessName} onChange={(e) => setForm({ ...form, businessName: e.target.value })} />
          </Field>
          <Field label="Teléfono de contacto" id="b-phone">
            <Input id="b-phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} inputMode="tel" />
          </Field>
          <Field label="Dirección" id="b-address" className="sm:col-span-2">
            <Input id="b-address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          </Field>
          <Field label="Zona horaria" id="b-tz">
            <Select value={form.timezone} onValueChange={(v) => setForm({ ...form, timezone: v })}>
              <SelectTrigger id="b-tz" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TIMEZONES.map((tz) => (
                  <SelectItem key={tz} value={tz}>
                    {tz}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Intervalo entre horas disponibles" id="b-slot">
            <Select value={String(form.slotMinutes)} onValueChange={(v) => setForm({ ...form, slotMinutes: Number(v) })}>
              <SelectTrigger id="b-slot" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[5, 10, 15, 20, 30, 45, 60].map((m) => (
                  <SelectItem key={m} value={String(m)}>
                    Cada {m} min
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Horario de apertura</CardTitle>
          <CardDescription>Solo se ofrecen huecos dentro de estos tramos. Los eventos de Google Calendar bloquean huecos adicionales.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col divide-y">
          {DAYS.map((name, i) => {
            const day = String(i + 1);
            const ranges = hours[day] ?? [];
            const enabled = ranges.length > 0;
            return (
              <div key={day} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start">
                <label className="flex w-36 shrink-0 items-center gap-3">
                  <Switch checked={enabled} onCheckedChange={(v) => setHours({ ...hours, [day]: v ? [["09:00", "14:00"]] : [] })} />
                  <span className={enabled ? "text-sm font-medium" : "text-sm text-muted-foreground"}>{name}</span>
                </label>
                <div className="flex flex-1 flex-col gap-2">
                  {ranges.map((r, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <Input type="time" value={r[0]} onChange={(e) => setRange(day, idx, 0, e.target.value)} className="w-28 tabular-nums" />
                      <span className="text-muted-foreground">–</span>
                      <Input type="time" value={r[1]} onChange={(e) => setRange(day, idx, 1, e.target.value)} className="w-28 tabular-nums" />
                      <Button variant="ghost" size="icon-sm" aria-label="Quitar tramo" onClick={() => setHours({ ...hours, [day]: ranges.filter((_, j) => j !== idx) })}>
                        <X />
                      </Button>
                    </div>
                  ))}
                  {enabled && ranges.length < 3 && (
                    <Button variant="ghost" size="sm" className="w-fit text-muted-foreground" onClick={() => setHours({ ...hours, [day]: [...ranges, ["16:00", "20:00"]] })}>
                      <Plus data-icon="inline-start" /> Añadir tramo
                    </Button>
                  )}
                  {!enabled && <p className="text-sm text-muted-foreground">Cerrado</p>}
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button onClick={submit} disabled={pending} size="lg">
          {pending ? <Loader2 className="animate-spin" /> : <Save data-icon="inline-start" />} Guardar cambios
        </Button>
      </div>
    </div>
  );
}

function Field({ label, id, className, children }: { label: string; id: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={`flex flex-col gap-1.5 ${className ?? ""}`}>
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}
