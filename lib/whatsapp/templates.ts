/**
 * Plantillas de WhatsApp. Deben existir y estar APROBADAS en Meta Business con estos nombres,
 * idioma "es" y categoría "Utility". El texto exacto a registrar está en README.md.
 */
export type TemplateKey = "recordatorio_24h" | "recordatorio_2h" | "cita_creada" | "cita_reprogramada" | "cita_cancelada";

export type TemplateVars = {
  nombre: string;
  servicio: string;
  fecha: string;
  hora: string;
  negocio: string;
};

export const BUTTON_PAYLOAD = {
  confirm: (id: string) => `CONFIRM:${id}`,
  reschedule: (id: string) => `RESCHEDULE:${id}`,
  cancel: (id: string) => `CANCEL:${id}`,
} as const;

export const TEMPLATES: Record<
  TemplateKey,
  { body: (v: TemplateVars) => string; params: (keyof TemplateVars)[]; buttons: ("confirm" | "reschedule" | "cancel")[] }
> = {
  recordatorio_24h: {
    params: ["nombre", "servicio", "fecha", "hora", "negocio"],
    buttons: ["confirm", "reschedule", "cancel"],
    body: (v) =>
      `Hola ${v.nombre}, te recordamos tu cita de ${v.servicio} el ${v.fecha} a las ${v.hora} en ${v.negocio}. ¿Podrás venir?`,
  },
  recordatorio_2h: {
    params: ["nombre", "hora", "negocio"],
    buttons: [],
    body: (v) => `Hola ${v.nombre}, hoy a las ${v.hora} tienes tu cita en ${v.negocio}. ¡Te esperamos!`,
  },
  cita_creada: {
    params: ["nombre", "servicio", "fecha", "hora", "negocio"],
    buttons: ["confirm", "reschedule", "cancel"],
    body: (v) => `Hola ${v.nombre}, hemos reservado tu cita de ${v.servicio} para el ${v.fecha} a las ${v.hora} en ${v.negocio}. Si no puedes venir, avísanos con los botones de abajo.`,
  },
  cita_reprogramada: {
    params: ["nombre", "servicio", "fecha", "hora", "negocio"],
    buttons: ["confirm", "reschedule", "cancel"],
    body: (v) => `Hola ${v.nombre}, tu cita de ${v.servicio} ha cambiado: ahora es el ${v.fecha} a las ${v.hora} en ${v.negocio}. Confírmanos que te viene bien.`,
  },
  cita_cancelada: {
    params: ["nombre", "fecha", "hora", "negocio"],
    buttons: [],
    body: (v) => `Hola ${v.nombre}, tu cita del ${v.fecha} a las ${v.hora} en ${v.negocio} ha sido cancelada. Escríbenos si quieres otra fecha.`,
  },
};

export const BUTTON_LABEL = { confirm: "Confirmar", reschedule: "Cambiar", cancel: "Cancelar" } as const;

/** Componentes para la API de Meta a partir de la plantilla y las variables. */
export function buildComponents(key: TemplateKey, vars: TemplateVars, appointmentId: string) {
  const t = TEMPLATES[key];
  const components: Parameters<typeof import("./client").sendTemplate>[0]["components"] = [
    { type: "body", parameters: t.params.map((p) => ({ type: "text", text: vars[p] })) },
  ];
  t.buttons.forEach((b, index) => {
    components.push({
      type: "button",
      sub_type: "quick_reply",
      index: String(index),
      parameters: [{ type: "payload", payload: BUTTON_PAYLOAD[b](appointmentId) }],
    });
  });
  return components;
}
