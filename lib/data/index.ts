import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { Interval } from "@/lib/availability";

export const getSettings = cache(async () => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("settings").select("*").eq("id", 1).single();
  if (error) throw new Error(`No se pudieron cargar los ajustes: ${error.message}`);
  return data;
});

export const getCurrentProfile = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
  return data ? { ...data, email: data.email ?? user.email ?? null } : null;
});

export const getServices = cache(async (activeOnly = true) => {
  const supabase = await createClient();
  let q = supabase.from("services").select("*").order("sort_order").order("name");
  if (activeOnly) q = q.eq("active", true);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data;
});

export const getStaff = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("*").order("full_name");
  return data ?? [];
});

export const APPOINTMENT_SELECT = "*, client:clients(*), service:services(*)" as const;

export async function getAppointmentsInRange(from: Date, to: Date) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("appointments")
    .select(APPOINTMENT_SELECT)
    .gte("starts_at", from.toISOString())
    .lt("starts_at", to.toISOString())
    .order("starts_at");
  if (error) throw new Error(error.message);
  return data;
}

export type AppointmentWithRelations = Awaited<ReturnType<typeof getAppointmentsInRange>>[number];

/** Intervalos ocupados (citas activas + bloqueos de Google) en un rango. */
export async function getBusyIntervals(from: Date, to: Date, ignoreAppointmentId?: string): Promise<Interval[]> {
  const supabase = await createClient();
  const [appts, blocks] = await Promise.all([
    supabase
      .from("appointments")
      .select("id, starts_at, ends_at")
      .in("status", ["pending", "confirmed"])
      .lt("starts_at", to.toISOString())
      .gt("ends_at", from.toISOString()),
    supabase.from("blocked_slots").select("starts_at, ends_at").lt("starts_at", to.toISOString()).gt("ends_at", from.toISOString()),
  ]);
  const list: Interval[] = [];
  for (const a of appts.data ?? []) {
    if (a.id === ignoreAppointmentId) continue;
    list.push({ start: new Date(a.starts_at), end: new Date(a.ends_at) });
  }
  for (const b of blocks.data ?? []) list.push({ start: new Date(b.starts_at), end: new Date(b.ends_at) });
  return list;
}

export async function searchClients(query: string, limit = 50) {
  const supabase = await createClient();
  let q = supabase.from("clients").select("*").order("full_name").limit(limit);
  const term = query.trim();
  if (term) {
    const digits = term.replace(/\D/g, "");
    q = digits.length >= 3 ? q.or(`full_name.ilike.%${term}%,phone.ilike.%${digits}%`) : q.ilike("full_name", `%${term}%`);
  }
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data;
}

export async function getClientDetail(id: string) {
  const supabase = await createClient();
  const [client, appointments, messages] = await Promise.all([
    supabase.from("clients").select("*").eq("id", id).maybeSingle(),
    supabase
      .from("appointments")
      .select("*, service:services(*), events:appointment_events(*)")
      .eq("client_id", id)
      .order("starts_at", { ascending: false })
      .limit(100),
    supabase.from("messages").select("*").eq("client_id", id).order("created_at", { ascending: false }).limit(100),
  ]);
  if (!client.data) return null;
  return { client: client.data, appointments: appointments.data ?? [], messages: messages.data ?? [] };
}

export async function getClientStats(clientIds: string[]) {
  if (clientIds.length === 0) return new Map<string, { total: number; next: string | null; last: string | null }>();
  const supabase = await createClient();
  const { data } = await supabase
    .from("appointments")
    .select("client_id, starts_at, status")
    .in("client_id", clientIds)
    .in("status", ["pending", "confirmed", "completed"]);
  const now = Date.now();
  const map = new Map<string, { total: number; next: string | null; last: string | null }>();
  for (const a of data ?? []) {
    const s = map.get(a.client_id) ?? { total: 0, next: null, last: null };
    s.total += 1;
    const t = new Date(a.starts_at).getTime();
    if (t >= now && (!s.next || t < new Date(s.next).getTime())) s.next = a.starts_at;
    if (t < now && (!s.last || t > new Date(s.last).getTime())) s.last = a.starts_at;
    map.set(a.client_id, s);
  }
  return map;
}
