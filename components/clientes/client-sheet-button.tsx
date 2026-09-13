"use client";

import { useState } from "react";
import { Pencil, UserPlus } from "lucide-react";
import type { Client } from "@/lib/supabase/database.types";
import { Button } from "@/components/ui/button";
import { ClientSheet } from "./client-sheet";

export function ClientSheetButton({ client, variant = "default", size }: { client?: Client; variant?: "default" | "outline" | "ghost"; size?: "sm" | "default" | "icon" }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant={variant} size={size} onClick={() => setOpen(true)} aria-label={client ? "Editar cliente" : "Nuevo cliente"}>
        {client ? <Pencil data-icon={size === "icon" ? undefined : "inline-start"} /> : <UserPlus data-icon="inline-start" />}
        {size !== "icon" && (client ? "Editar" : "Nuevo cliente")}
      </Button>
      {open && <ClientSheet open={open} onOpenChange={setOpen} client={client} />}
    </>
  );
}
