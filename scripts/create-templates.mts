/**
 * Crea (o comprueba) las plantillas de WhatsApp en la cuenta de Meta.
 * Uso: node scripts/create-templates.mts
 * Requiere META_ACCESS_TOKEN y META_WABA_ID en .env.local (token con whatsapp_business_management).
 */
import { readFileSync } from "node:fs";

for (const line of readFileSync(".env.local", "utf8").split("\n")) {
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (m && !process.env[m[1]!]) process.env[m[1]!] = m[2]!;
}
const token = process.env.META_ACCESS_TOKEN!;
const waba = process.env.META_WABA_ID!;
const version = process.env.META_API_VERSION ?? "v21.0";
if (!token || !waba) throw new Error("Faltan META_ACCESS_TOKEN o META_WABA_ID");

const EXAMPLE = ["María", "Consulta", "jueves 18 de septiembre", "10:30", "Clínica Pitarch"];
const BUTTONS = [
  { type: "QUICK_REPLY", text: "Confirmar" },
  { type: "QUICK_REPLY", text: "Cambiar" },
  { type: "QUICK_REPLY", text: "Cancelar" },
];

const templates = [
  {
    name: "recordatorio_24h",
    text: "Hola {{1}}, te recordamos tu cita de {{2}} el {{3}} a las {{4}} en {{5}}. ¿Podrás venir?",
    example: EXAMPLE,
    buttons: BUTTONS,
  },
  {
    name: "recordatorio_2h",
    text: "Hola {{1}}, hoy a las {{2}} tienes tu cita en {{3}}. ¡Te esperamos!",
    example: ["María", "10:30", "Clínica Pitarch"],
    buttons: [],
  },
  {
    name: "cita_creada",
    text: "Hola {{1}}, hemos reservado tu cita de {{2}} para el {{3}} a las {{4}} en {{5}}. Si no puedes venir, avísanos con los botones de abajo.",
    example: EXAMPLE,
    buttons: BUTTONS,
  },
  {
    name: "cita_reprogramada",
    text: "Hola {{1}}, tu cita de {{2}} ha cambiado: ahora es el {{3}} a las {{4}} en {{5}}. Confírmanos que te viene bien.",
    example: EXAMPLE,
    buttons: BUTTONS,
  },
  {
    name: "cita_cancelada",
    text: "Hola {{1}}, tu cita del {{2}} a las {{3}} en {{4}} ha sido cancelada. Escríbenos si quieres otra fecha.",
    example: ["María", "jueves 18 de septiembre", "10:30", "Clínica Pitarch"],
    buttons: [],
  },
];

async function main() {
  const existing = await fetch(`https://graph.facebook.com/${version}/${waba}/message_templates?fields=name,status,language&limit=100&access_token=${token}`)
    .then((r) => r.json() as Promise<{ data?: { name: string; status: string; language: string }[] }>);
  const have = new Map((existing.data ?? []).map((t) => [`${t.name}/${t.language}`, t.status]));

  for (const t of templates) {
    const key = `${t.name}/es`;
    if (have.has(key)) {
      console.log(`= ${t.name}: ya existe (${have.get(key)})`);
      continue;
    }
    const components: unknown[] = [{ type: "BODY", text: t.text, example: { body_text: [t.example] } }];
    if (t.buttons.length) components.push({ type: "BUTTONS", buttons: t.buttons });
    const res = await fetch(`https://graph.facebook.com/${version}/${waba}/message_templates`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ name: t.name, language: "es", category: "UTILITY", allow_category_change: true, components }),
    });
    const json = (await res.json()) as { id?: string; status?: string; error?: { message?: string; error_user_msg?: string } };
    if (!res.ok || json.error) console.log(`✗ ${t.name}: ${json.error?.error_user_msg ?? json.error?.message}`);
    else console.log(`+ ${t.name}: creada (${json.status})`);
  }
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
