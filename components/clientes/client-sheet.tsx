"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Save, Trash2 } from "lucide-react";
import { deleteClientAction, saveClientAction } from "@/app/actions/clients";
import type { Client } from "@/lib/supabase/database.types";
import { ResponsiveSheet } from "@/components/common/responsive-sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";

export function ClientSheet({ open, onOpenChange, client }: { open: boolean; onOpenChange: (o: boolean) => void; client?: Client | null }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [form, setForm] = useState({
    fullName: client?.full_name ?? "",
    phone: client?.phone ?? "",
    email: client?.email ?? "",
    notes: client?.notes ?? "",
    whatsappOptIn: client?.whatsapp_opt_in ?? true,
  });
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  const submit = () =>
    start(async () => {
      const res = await saveClientAction({ id: client?.id, ...form });
      if (!res.ok) return void toast.error(res.error);
      toast.success(client ? "Cliente actualizado" : "Cliente creado");
      onOpenChange(false);
      if (!client) router.push(`/clientes/${res.data.id}`);
      else router.refresh();
    });

  const remove = () =>
    start(async () => {
      if (!client) return;
      const res = await deleteClientAction(client.id);
      if (!res.ok) return void toast.error(res.error);
      toast.success("Cliente eliminado");
      onOpenChange(false);
      router.push("/clientes");
    });

  return (
    <>
      <ResponsiveSheet
        open={open}
        onOpenChange={onOpenChange}
        title={client ? "Editar cliente" : "Nuevo cliente"}
        footer={
          <div className="flex items-center justify-between gap-2">
            {client ? (
              <Button variant="ghost" className="text-destructive" onClick={() => setConfirmDelete(true)} disabled={pending}>
                <Trash2 data-icon="inline-start" /> Eliminar
              </Button>
            ) : (
              <span />
            )}
            <Button onClick={submit} disabled={pending || form.fullName.trim().length < 2 || form.phone.trim().length < 6} size="lg">
              {pending ? <Loader2 className="animate-spin" /> : <Save data-icon="inline-start" />} Guardar
            </Button>
          </div>
        }
      >
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <Field label="Nombre y apellidos" htmlFor="c-name">
            <Input id="c-name" value={form.fullName} onChange={(e) => set("fullName", e.target.value)} autoFocus={!client} className="h-10" />
          </Field>
          <Field label="Móvil (WhatsApp)" htmlFor="c-phone" hint="Se usará para los recordatorios">
            <Input id="c-phone" value={form.phone} onChange={(e) => set("phone", e.target.value)} inputMode="tel" placeholder="600 111 222" className="h-10" />
          </Field>
          <Field label="Email" htmlFor="c-email">
            <Input id="c-email" type="email" value={form.email} onChange={(e) => set("email", e.target.value)} placeholder="Opcional" className="h-10" />
          </Field>
          <Field label="Notas" htmlFor="c-notes">
            <Textarea id="c-notes" value={form.notes} onChange={(e) => set("notes", e.target.value)} rows={3} placeholder="Preferencias, alergias, observaciones…" />
          </Field>
          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border bg-card p-3">
            <div>
              <p className="text-sm font-medium">Acepta mensajes de WhatsApp</p>
              <p className="text-xs text-muted-foreground">Desactívalo si el cliente no quiere recibir avisos</p>
            </div>
            <Switch checked={form.whatsappOptIn} onCheckedChange={(v) => set("whatsappOptIn", v)} />
          </label>
        </form>
      </ResponsiveSheet>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar a {client?.full_name}?</AlertDialogTitle>
            <AlertDialogDescription>Se borrarán también todas sus citas y mensajes. Esta acción no se puede deshacer.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Volver</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-white hover:bg-destructive/90" onClick={remove}>
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function Field({ label, htmlFor, hint, children }: { label: string; htmlFor: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
