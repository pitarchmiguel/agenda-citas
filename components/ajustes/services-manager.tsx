"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { deleteServiceAction, saveServiceAction } from "@/app/actions/settings";
import type { Service } from "@/lib/supabase/database.types";
import { fmtDuration, fmtPrice } from "@/lib/format";
import { serviceColor } from "@/components/agenda/appointment-sheet";
import { ResponsiveSheet } from "@/components/common/responsive-sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardAction } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const COLORS = ["orange", "teal", "blue", "violet", "amber", "rose", "green", "gray"];

export function ServicesManager({ services }: { services: Service[] }) {
  const [editing, setEditing] = useState<Service | null | "new">(null);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Servicios</CardTitle>
        <CardDescription>Definen la duración de la cita y aparecen en los mensajes al cliente.</CardDescription>
        <CardAction>
          <Button size="sm" onClick={() => setEditing("new")}>
            <Plus data-icon="inline-start" /> Añadir
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        {services.length === 0 ? (
          <p className="text-sm text-muted-foreground">Todavía no hay servicios.</p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {services.map((s) => (
              <li key={s.id}>
                <button type="button" onClick={() => setEditing(s)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-muted/60">
                  <span className={cn("size-2.5 rounded-full", serviceColor(s.color))} />
                  <span className="flex-1 text-sm font-medium">{s.name}</span>
                  <span className="text-xs text-muted-foreground">{fmtDuration(s.duration_minutes)}</span>
                  {s.price_cents != null && <span className="text-xs text-muted-foreground">{fmtPrice(s.price_cents)}</span>}
                  {!s.active && <Badge variant="outline">Inactivo</Badge>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
      {editing && <ServiceSheet service={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    </Card>
  );
}

function ServiceSheet({ service, onClose }: { service: Service | null; onClose: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [form, setForm] = useState({
    name: service?.name ?? "",
    durationMinutes: service?.duration_minutes ?? 30,
    price: service?.price_cents != null ? service.price_cents / 100 : ("" as number | ""),
    color: service?.color ?? "orange",
    active: service?.active ?? true,
  });

  const submit = () =>
    start(async () => {
      const res = await saveServiceAction({ id: service?.id, ...form, price: form.price === "" ? null : Number(form.price) });
      if (!res.ok) return void toast.error(res.error);
      toast.success("Servicio guardado");
      onClose();
      router.refresh();
    });
  const remove = () =>
    start(async () => {
      if (!service) return;
      const res = await deleteServiceAction(service.id);
      if (!res.ok) return void toast.error(res.error);
      toast.success("Servicio eliminado");
      onClose();
      router.refresh();
    });

  return (
    <ResponsiveSheet
      open
      onOpenChange={(o) => !o && onClose()}
      title={service ? "Editar servicio" : "Nuevo servicio"}
      footer={
        <div className="flex items-center justify-between">
          {service ? (
            <Button variant="ghost" className="text-destructive" onClick={remove} disabled={pending}>
              <Trash2 data-icon="inline-start" /> Eliminar
            </Button>
          ) : (
            <span />
          )}
          <Button onClick={submit} disabled={pending || !form.name.trim()} size="lg">
            {pending && <Loader2 className="animate-spin" />} Guardar
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="s-name">Nombre</Label>
          <Input id="s-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus className="h-10" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="s-dur">Duración (min)</Label>
            <Input id="s-dur" type="number" min={5} max={600} step={5} value={form.durationMinutes} onChange={(e) => setForm({ ...form, durationMinutes: Number(e.target.value) })} className="h-10" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="s-price">Precio (€)</Label>
            <Input id="s-price" type="number" min={0} step={0.5} value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value === "" ? "" : Number(e.target.value) })} placeholder="Opcional" className="h-10" />
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>Color</Label>
          <div className="flex gap-2">
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={c}
                onClick={() => setForm({ ...form, color: c })}
                className={cn("size-7 rounded-full ring-offset-2 ring-offset-background transition-all", serviceColor(c), form.color === c && "ring-2 ring-foreground")}
              />
            ))}
          </div>
        </div>
        <label className="flex cursor-pointer items-center justify-between rounded-lg border p-3">
          <span className="text-sm font-medium">Activo</span>
          <Switch checked={form.active} onCheckedChange={(v) => setForm({ ...form, active: v })} />
        </label>
      </div>
    </ResponsiveSheet>
  );
}
