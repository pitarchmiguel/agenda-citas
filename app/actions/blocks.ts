"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/data";
import { createBlock, deleteBlock } from "@/lib/blocks";

type Result<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

const schema = z.object({
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  title: z.string().trim().max(120).optional(),
});

export async function createBlockAction(raw: z.input<typeof schema>): Promise<Result<{ id: string }>> {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Datos no válidos" };
  const start = new Date(parsed.data.startsAt);
  const end = new Date(parsed.data.endsAt);
  if (end <= start) return { ok: false, error: "La hora de fin debe ser posterior a la de inicio" };
  try {
    const [supabase, profile] = await Promise.all([createClient(), getCurrentProfile()]);
    if (!profile) return { ok: false, error: "Sesión caducada" };
    const block = await createBlock(supabase, { startsAt: start, endsAt: end, title: parsed.data.title || null, createdBy: profile.id });
    revalidatePath("/agenda");
    revalidatePath("/hoy");
    return { ok: true, data: { id: block.id } };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Error" };
  }
}

export async function deleteBlockAction(id: string): Promise<Result> {
  try {
    const supabase = await createClient();
    await deleteBlock(supabase, z.string().uuid().parse(id));
    revalidatePath("/agenda");
    revalidatePath("/hoy");
    return { ok: true, data: undefined };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Error" };
  }
}
