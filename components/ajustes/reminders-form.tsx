"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Loader2, Save } from "lucide-react";
import { saveReminderSettingsAction } from "@/app/actions/settings";
import type { Settings } from "@/lib/supabase/database.types";
import { TEMPLATES, BUTTON_LABEL } from "@/lib/whatsapp/templates";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

const OPTIONS = [
  { minutes: 2880, label: "48 h antes" },
  { minutes: 1440, label: "24 h antes" },
  { minutes: 180, label: "3 h antes" },
  { minutes: 120, label: "2 h antes" },
  { minutes: 60, label: "1 h antes" },
];

export function RemindersForm({ settings }: { settings: Settings }) {
  const [pending, start] = useTransition();
  const [offsets, setOffsets] = useState<number[]>(settings.reminder_offsets);
  const [onlyUnconfirmed, setOnlyUnconfirmed] = useState(settings.remind_only_unconfirmed);
  const [creation, setCreation] = useState(settings.send_creation_message);

  const toggle = (m: number) => setOffsets((o) => (o.includes(m) ? o.filter((x) => x !== m) : [...o, m]));
  const submit = () =>
    start(async () => {
      const res = await saveReminderSettingsAction({ offsets, remindOnlyUnconfirmed: onlyUnconfirmed, sendCreationMessage: creation });
      if (!res.ok) return void toast.error(res.error);
      toast.success("Recordatorios guardados");
    });

  const preview = { nombre: "María", servicio: "Consulta", fecha: "jueves 18 de septiembre", hora: "10:30", negocio: settings.business_name };

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Cuándo recordar</CardTitle>
          <CardDescription>Los recordatorios de 24 h o más incluyen botones para confirmar, cambiar o cancelar. Los más cercanos son solo un aviso.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-2">
            {OPTIONS.map((o) => (
              <button
                key={o.minutes}
                type="button"
                onClick={() => toggle(o.minutes)}
                className={cn(
                  "rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors",
                  offsets.includes(o.minutes) ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-muted",
                )}
              >
                {o.label}
              </button>
            ))}
          </div>
          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border p-3">
            <div>
              <p className="text-sm font-medium">Aviso corto solo a quien no ha confirmado</p>
              <p className="text-xs text-muted-foreground">Si el cliente ya confirmó, no se envía el recordatorio de pocas horas antes.</p>
            </div>
            <Switch checked={onlyUnconfirmed} onCheckedChange={setOnlyUnconfirmed} />
          </label>
          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border p-3">
            <div>
              <p className="text-sm font-medium">Confirmar por WhatsApp al crear la cita</p>
              <p className="text-xs text-muted-foreground">Puedes desactivarlo cita a cita al crearla.</p>
            </div>
            <Switch checked={creation} onCheckedChange={setCreation} />
          </label>
          <div className="flex justify-end">
            <Button onClick={submit} disabled={pending}>
              {pending ? <Loader2 className="animate-spin" /> : <Save data-icon="inline-start" />} Guardar
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Mensajes que recibe el cliente</CardTitle>
          <CardDescription>Estas plantillas deben estar aprobadas en tu cuenta de WhatsApp Business (ver README). Así se verán:</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-2">
          {(Object.keys(TEMPLATES) as (keyof typeof TEMPLATES)[]).map((key) => {
            const t = TEMPLATES[key];
            return (
              <div key={key} className="rounded-xl bg-[oklch(0.95_0.02_150)] p-3 text-sm dark:bg-[oklch(0.28_0.03_150)]">
                <p className="mb-1 font-mono text-[10px] text-muted-foreground">{key}</p>
                <p className="rounded-lg bg-card p-2.5 shadow-sm">{t.body(preview)}</p>
                {t.buttons.length > 0 && (
                  <div className="mt-1.5 grid grid-cols-3 gap-1">
                    {t.buttons.map((b) => (
                      <span key={b} className="rounded-md bg-card py-1.5 text-center text-xs font-medium text-[oklch(0.5_0.12_250)] shadow-sm">
                        {BUTTON_LABEL[b]}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
