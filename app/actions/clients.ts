"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { searchClients } from "@/lib/data";
import { normalizePhone } from "@/lib/format";
import type { Client } from "@/lib/supabase/database.types";

type Result<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

export async function searchClientsAction(query: string): Promise<Client[]> {
  return searchClients(query, 20);
}

const clientSchema = z.object({
  id: z.string().uuid().optional(),
  fullName: z.string().trim().min(2, "El nombre es demasiado corto").max(120),
  phone: z.string().trim().min(6, "Teléfono no válido"),
  email: z.string().trim().email("Email no válido").or(z.literal("")).optional(),
  notes: z.string().trim().max(2000).optional(),
  whatsappOptIn: z.boolean().default(true),
});
export type ClientInput = z.input<typeof clientSchema>;

export async function saveClientAction(raw: ClientInput): Promise<Result<{ id: string }>> {
  const parsed = clientSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Datos no válidos" };
  const input = parsed.data;
  const phone = normalizePhone(input.phone);
  if (!phone) return { ok: false, error: "El teléfono no es válido. Usa formato 600 111 222 o +34 600 111 222" };

  const supabase = await createClient();
  const payload = {
    full_name: input.fullName,
    phone,
    email: input.email || null,
    notes: input.notes || null,
    whatsapp_opt_in: input.whatsappOptIn,
  };

  const query = input.id
    ? supabase.from("clients").update(payload).eq("id", input.id).select("id").single()
    : supabase.from("clients").insert(payload).select("id").single();
  const { data, error } = await query;
  if (error) {
    if (error.code === "23505") return { ok: false, error: "Ya existe un cliente con ese teléfono" };
    return { ok: false, error: error.message };
  }
  revalidatePath("/clientes", "layout");
  return { ok: true, data: { id: data.id } };
}

export async function deleteClientAction(id: string): Promise<Result> {
  const supabase = await createClient();
  const { error } = await supabase.from("clients").delete().eq("id", id);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/clientes", "layout");
  revalidatePath("/agenda");
  revalidatePath("/hoy");
  return { ok: true, data: undefined };
}
