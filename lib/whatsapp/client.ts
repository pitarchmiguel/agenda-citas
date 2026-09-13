import "server-only";
import { env } from "@/lib/env";

type TemplateComponent =
  | { type: "body"; parameters: { type: "text"; text: string }[] }
  | { type: "button"; sub_type: "quick_reply" | "url"; index: string; parameters: { type: "payload" | "text"; payload?: string; text?: string }[] };

export class WhatsAppError extends Error {
  constructor(
    message: string,
    public readonly code?: number,
  ) {
    super(message);
  }
}

async function graph(path: string, body: unknown): Promise<{ messages?: { id: string }[] }> {
  const url = `https://graph.facebook.com/${env.meta.apiVersion()}/${path}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${env.meta.accessToken()}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as { error?: { message?: string; code?: number; error_data?: { details?: string } } } & {
    messages?: { id: string }[];
  };
  if (!res.ok || json.error) {
    const e = json.error;
    throw new WhatsAppError(e?.error_data?.details ?? e?.message ?? `Meta respondió ${res.status}`, e?.code);
  }
  return json;
}

/** Número en formato Meta: sin '+' */
export function toWaNumber(phoneE164: string) {
  return phoneE164.replace(/^\+/, "");
}

export function fromWaNumber(waId: string) {
  return `+${waId.replace(/\D/g, "")}`;
}

export async function sendTemplate(input: { to: string; name: string; language?: string; components: TemplateComponent[] }) {
  const res = await graph(`${env.meta.phoneNumberId()}/messages`, {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: toWaNumber(input.to),
    type: "template",
    template: { name: input.name, language: { code: input.language ?? "es" }, components: input.components },
  });
  return res.messages?.[0]?.id ?? null;
}

/** Texto libre: solo válido dentro de las 24 h posteriores al último mensaje del cliente. */
export async function sendText(input: { to: string; body: string; previewUrl?: boolean }) {
  const res = await graph(`${env.meta.phoneNumberId()}/messages`, {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: toWaNumber(input.to),
    type: "text",
    text: { body: input.body, preview_url: input.previewUrl ?? false },
  });
  return res.messages?.[0]?.id ?? null;
}

export async function markAsRead(messageId: string) {
  await graph(`${env.meta.phoneNumberId()}/messages`, { messaging_product: "whatsapp", status: "read", message_id: messageId }).catch(() => {});
}
