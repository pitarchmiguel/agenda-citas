"use client";

import { useEffect, useState } from "react";
import { Check, Search, UserPlus, X } from "lucide-react";
import { searchClientsAction } from "@/app/actions/clients";
import type { Client } from "@/lib/supabase/database.types";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { ClientAvatar } from "@/components/common/client-avatar";
import { fmtPhone } from "@/lib/format";
import { cn } from "@/lib/utils";

export type PickedClient = { id: string; full_name: string; phone: string } | { fullName: string; phone: string };

export function ClientPicker({ value, onChange }: { value: PickedClient | null; onChange: (c: PickedClient | null) => void }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Client[]>([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");

  useEffect(() => {
    if (value || creating) return;
    let cancelled = false;
    const t = setTimeout(async () => {
      setLoading(true);
      const list = await searchClientsAction(query);
      if (!cancelled) {
        setResults(list);
        setLoading(false);
      }
    }, 180);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [query, value, creating]);

  if (value) {
    const name = "id" in value ? value.full_name : value.fullName;
    return (
      <div className="flex items-center gap-3 rounded-lg border bg-card p-2.5">
        <ClientAvatar name={name} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{name}</p>
          <p className="text-xs text-muted-foreground">
            {fmtPhone(value.phone)}
            {"id" in value ? "" : " · nuevo cliente"}
          </p>
        </div>
        <Button variant="ghost" size="icon-sm" onClick={() => onChange(null)} aria-label="Cambiar cliente">
          <X />
        </Button>
      </div>
    );
  }

  if (creating) {
    return (
      <div className="flex flex-col gap-3 rounded-lg border bg-card p-3">
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium">Nuevo cliente</p>
          <Button variant="ghost" size="xs" onClick={() => setCreating(false)}>
            Buscar existente
          </Button>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="new-name">Nombre</Label>
          <Input id="new-name" value={newName} onChange={(e) => setNewName(e.target.value)} autoFocus placeholder="Nombre y apellidos" className="h-9" />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="new-phone">Móvil (WhatsApp)</Label>
          <Input id="new-phone" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} inputMode="tel" placeholder="600 111 222" className="h-9" />
        </div>
        <Button
          type="button"
          disabled={newName.trim().length < 2 || newPhone.replace(/\D/g, "").length < 9}
          onClick={() => onChange({ fullName: newName.trim(), phone: newPhone.trim() })}
        >
          <Check data-icon="inline-start" /> Usar este cliente
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar por nombre o teléfono"
          className="h-9 pl-8"
          autoComplete="off"
        />
      </div>
      <div className="max-h-56 overflow-y-auto rounded-lg border bg-card">
        {loading && results.length === 0 ? (
          <p className="px-3 py-4 text-center text-sm text-muted-foreground">Buscando…</p>
        ) : results.length === 0 ? (
          <p className="px-3 py-4 text-center text-sm text-muted-foreground">Sin resultados</p>
        ) : (
          <ul className="divide-y">
            {results.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => onChange({ id: c.id, full_name: c.full_name, phone: c.phone })}
                  className={cn("flex w-full items-center gap-3 px-3 py-2 text-left transition-colors hover:bg-muted")}
                >
                  <ClientAvatar name={c.full_name} className="size-8" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{c.full_name}</p>
                    <p className="text-xs text-muted-foreground">{fmtPhone(c.phone)}</p>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <Button type="button" variant="outline" onClick={() => setCreating(true)}>
        <UserPlus data-icon="inline-start" /> Nuevo cliente
      </Button>
    </div>
  );
}
